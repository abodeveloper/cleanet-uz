/**
 * Cleanet'ning SMS'dan sof foydasi — super admin «SMS xizmati → Korxonalar»
 * dagi «Foyda» bloki (owner 2026-12-07: «SMS dan qancha foyda ko'ryabman,
 * hammasi hisob bo'lib ko'rinadimi, hamma narsani inobatga ol»). Sof qoidalar
 * BITTA joyda; so'rovlar `PlatformSmsOverviewService.profitFor` da.
 *
 * Sof foyda = korxonalardan yechilgan − Eskiz'ning shu oy HAQIQIY sarfi
 * (`report/total-by-month`) − sovg'a qilingan balans − Click komissiyasi.
 * Eskiz sarfi qatorlarga bo'linadi: yechilganlarning tannarxi (yakunda
 * yozilgan `eskiz_cost`), tarifdagi tekin SMS va Cleanet to'lagan kirish
 * kodlari (qism × bir qism narxi — taxmin), qolgani «boshqa» (xodim kodlari,
 * sinov SMS, taxmin farqi) — ishorasi bilan, nolga qirqilmaydi: u bizning
 * hisobimiz Eskiz bilan qanchalik mos kelishini ko'rsatadi.
 *
 * Rejected:
 * - «boshqa» ni o'zimiz hisoblash (xodim SMS'ini alohida jadvalda kuzatish) —
 *   Eskiz jami baribir hammasini o'z ichiga oladi, farq qatori esa xatoni
 *   ko'rsatadi; alohida jadval yangi yozuv yo'lini talab qilardi;
 * - sovg'ani sarflanganda ayirish — balans bitta (sovg'a va o'z puli
 *   aralash), qaysi so'm sovg'adan ekanini bilib bo'lmaydi; berilgan oyida
 *   ayiriladi (yorliq ham shuni aytadi);
 * - yakunlanmagan xabarnomani taxmin narxi bilan daromadga qo'shish — taxmin
 *   ataylab baland, foyda soxta ko'tarilardi. Uning Eskiz tannarxi (taxmin)
 *   Eskiz jamidan ayiriladi va natija «≈» bo'ladi.
 */

export type EskizMonth = {
  /** Jami sarf (reklama + xizmat), so'm. */
  total: number;
  /** Reklama (xabarnoma) sarfi. */
  ad: number;
  /** Xizmat SMS'i sarfi (buyurtma, kod, xodim). */
  service: number;
  parts: number;
};

/**
 * `report/total-by-month?year=` javobi → `YYYY-MM` bo'yicha. Javobda
 * bo'lmagan oy — o'sha oyda sarf yo'q (2026-12-07 da haqiqiy javob bilan
 * tekshirildi: bo'sh oylar ro'yxatda yo'q). `null` — javob tanilmadi.
 */
export function parseEskizMonths(raw: unknown): Map<string, EskizMonth> | null {
  const data = (raw as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return null;
  const out = new Map<string, EskizMonth>();
  for (const r of data) {
    const o = (r ?? {}) as Record<string, unknown>;
    const year = Number(o.year);
    const month = Number(o.month);
    if (!Number.isInteger(year) || !(month >= 1 && month <= 12)) continue;
    const num = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const ad = num(o.ad_spent);
    const service = num(o.spent);
    const total = o.total_spent != null ? num(o.total_spent) : ad + service;
    out.set(`${year}-${String(month).padStart(2, '0')}`, {
      total,
      ad,
      service,
      parts: num(o.total_parts),
    });
  }
  return out;
}

export type SmsProfitInput = {
  /** Korxonalar balansidan yechilgan (yakunlangan), so'm. */
  charged: number;
  /** Shularning Eskiz tannarxi (yozilgan yoki ustamadan taxmin). */
  chargedEskiz: number;
  /** Tannarx taxmin qilingan qator bormi (eski yoki narxi aniqlanmagan). */
  chargedApprox: boolean;
  /** Tarifdagi tekin SMS qismlari va Cleanet to'lagan kirish kodi qismlari. */
  freeParts: number;
  codeParts: number;
  /** Bir xizmat qismining taxminiy Eskiz narxi. */
  servicePartPrice: number;
  /** Eskiz'ning shu oy haqiqiy sarfi; `null` — bilib bo'lmadi. */
  eskizTotal: number | null;
  /** Yakunlanmagan xabarnomalarning taxminiy Eskiz tannarxi va band summasi. */
  pendingEskiz: number;
  pendingHeld: number;
  /** Shu oy berilgan sovg'a balans. */
  gift: number;
  /** Shu oy Click orqali to'langan SMS to'ldirishlari. */
  clickTopups: number;
  /** Click komissiyasi foizi; `null` — kiritilmagan. */
  clickFeePct: number | null;
};

export function smsProfit(i: SmsProfitInput) {
  const r = Math.round;
  const markup = r(i.charged - i.chargedEskiz);
  const freeCost = r(i.freeParts * i.servicePartPrice);
  const codesCost = r(i.codeParts * i.servicePartPrice);
  const clickFee =
    i.clickFeePct == null ? 0 : r((i.clickTopups * i.clickFeePct) / 100);
  // Eskiz yechgan, lekin yuqoridagi qatorlarda yo'q: xodim kodlari, sinov
  // SMS, Eskiz rad etmagan lekin bizda «ketmadi» bo'lganlar, taxmin farqi.
  const other =
    i.eskizTotal == null
      ? null
      : r(
          i.eskizTotal - i.pendingEskiz - i.chargedEskiz - freeCost - codesCost,
        );
  const net = r(
    markup - freeCost - codesCost - (other ?? 0) - r(i.gift) - clickFee,
  );
  return {
    charged: r(i.charged),
    chargedEskiz: r(i.chargedEskiz),
    markup,
    freeParts: i.freeParts,
    freeCost,
    codeParts: i.codeParts,
    codesCost,
    eskizTotal: i.eskizTotal == null ? null : r(i.eskizTotal),
    other,
    gift: r(i.gift),
    clickTopups: r(i.clickTopups),
    clickFee,
    clickFeePct: i.clickFeePct,
    /** Click to'lovi bor, lekin foiz kiritilmagan — komissiya hisobda yo'q. */
    clickFeeMissing: i.clickFeePct == null && i.clickTopups > 0,
    /** Yakunlanmagan xabarnomalar: korxonadan hali yechilmagan band summa. */
    pendingHeld: r(i.pendingHeld),
    net,
    /** Raqam taxminiy: Eskiz javob bermadi, tannarx taxmin yoki yakunlanmagan bor. */
    approx: i.eskizTotal == null || i.chargedApprox || i.pendingHeld > 0,
  };
}

export type SmsProfit = ReturnType<typeof smsProfit>;
