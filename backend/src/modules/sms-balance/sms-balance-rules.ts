/**
 * Korxona SMS balansi — sof qoidalar (pul hisobi BITTA joyda).
 *
 * Balans reklama (aksiya/yangilik) SMS'i uchun: korxona oldindan to'laydi,
 * har yuborishda avval taxminiy summa BAND qilinadi (`reserve`), keyin
 * Eskiz'ning haqiqiy narxi bilan yakunlanadi (`settle`) — farq qaytadi.
 * Shu bilan Eskiz qaysi SMS uchun haq olishidan qat'i nazar korxona
 * haqiqatda yechilgan pul + ustamani to'laydi.
 */
export type SmsBalanceConfig = {
  markupPct: number;
  /** Xizmat SMS'i bir qismining taxminiy Eskiz narxi (so'm). */
  servicePartPrice?: number;
  topupMin: number;
  serviceReserve: number;
  /** Aksiya SMS'ining bir martalik sovg'asi, so'm (0 — o'chiq). */
  promoGift?: number;
  topupEnabled: boolean;
  /** Taxmin uchun bir qism narxi (Eskiz, so'm). */
  partPrice?: number;
  /** Click komissiyasi, foiz (faqat «Foyda» hisobi); `null` — kiritilmagan. */
  clickFeePct?: number | null;
};

/**
 * Korxona SMS hisobi rejimi (`companies.sms_billing`, 2026-11-30):
 * - `included` — xizmat SMS'i avval tarifdagi tekin qismdan (oylik chegara),
 *   u tugagach balansdan ustama bilan (2026-12-05); aksiya SMS'i balansdan;
 * - `at_cost` — tekin qism yo'q, HAMMA SMS balansdan (ustama standart 0).
 */
export type SmsBilling = 'included' | 'at_cost';

export function smsBillingOf(value: unknown): SmsBilling {
  return value === 'at_cost' ? 'at_cost' : 'included';
}

/**
 * Korxonaga amaldagi ustama: korxonaning o'z foizi birinchi (egasi
 * 2026-12-05: «ba'zisida bor, ba'zisida yo'q»), bo'sh bo'lsa tannarx
 * rejimida 0, aks holda platformaniki.
 */
export function markupFor(
  billing: SmsBilling,
  platformPct: number,
  ownPct?: number | null,
): number {
  if (ownPct != null && Number.isFinite(ownPct)) return Math.max(0, ownPct);
  return billing === 'at_cost' ? 0 : Math.max(0, platformPct);
}

/**
 * Xizmat SMS'i kim hisobidan ketadi (2026-12-05, egasining qarori):
 * - `quota` — tarifdagi tekin qism hali bor (yoki chegara 0 — cheklanmagan);
 * - `balance` — tekin qism tugagan yoki tannarx rejimi: korxona balansidan.
 * Rejected: tekin qism tugaganda SMS'ni jim to'xtatish (oldingi holat —
 * mijoz «tayyor» SMS'ini, kirish kodini olmasdi, rahbar bilmasdi) va tekin
 * qismsiz faqat oldindan to'lov (ko'p korxona to'ldirmay SMS'siz qolardi).
 */
export function servicePayer(input: {
  billing: SmsBilling;
  limit: number;
  used: number;
}): 'quota' | 'balance' {
  if (input.billing === 'at_cost') return 'balance';
  return input.limit > 0 && input.used >= input.limit ? 'balance' : 'quota';
}

/**
 * Tekin qism ham, balans ham tugaganda kirish kodi baribir ketadi (Cleanet
 * to'laydi) — mijoz Kabinetga kira olishi kerak. Ochiq endpoint: korxonaga
 * oyiga shuncha kod qismidan keyin Cleanet to'lamaydi (kuniga 50 ta kod
 * chegarasi — `CODE_COMPANY_DAILY_SMS_MAX` — ustiga oylik tormoz).
 */
export const FREE_LOGIN_CODES_MONTHLY_MAX = 200;

/**
 * Aksiya xabarnomasi balansni oxirigacha yemasin: xizmat SMS'i balansdan
 * to'lanadigan korxonada shuncha summa ularga qoladi (egasi 2026-12-05
 * rozi bo'ldi). ≈ 100 ta bir qismli xizmat SMS'i.
 */
export const PROMO_SERVICE_KEEP = 20_000;

/**
 * Shu korxonada aksiya uchun balansda qoldiriladigan summa. Zaxira faqat
 * xizmat SMS'i haqiqatan balansdan to'lanishi mumkin bo'lganda: SMS yoqiq,
 * kamida bitta guruh tanlangan va tannarx rejimi yoki tekin qism cheklangan.
 * Hamma guruh o'chiq korxonada 20 000 so'm hech qachon ishlatilmay qotib
 * qolardi (owner 2026-12-06). Cheklanmagan tekin qismli korxonada ham — xizmat
 * SMS'i balansga tegmaydi. Korxona hali o'z pulini kiritmagan (`paidIn`
 * false — balansda faqat Cleanet sovg'asi) bo'lsa ham zaxira yo'q: aks holda
 * 20 000 so'mlik sovg'aning hammasi zaxiraga ketib, aksiyaga 0 qolardi.
 */
export function promoServiceKeep(
  p: {
    off: string | null;
    groups: readonly string[];
    billing: SmsBilling;
    limit: number;
  },
  paidIn: boolean,
): number {
  if (!paidIn || p.off || p.groups.length === 0) return 0;
  return p.billing === 'at_cost' || p.limit > 0 ? PROMO_SERVICE_KEEP : 0;
}

/** Tekin qismning shu ulushi ishlatilganda rahbar oldindan ogohlantiriladi. */
export const SMS_QUOTA_NEAR_PCT = 80;

/**
 * Tarifdagi tekin SMS haqida ogohlantirish (oyiga bittadan): `used` —
 * tugadi (endi balansdan), `near` — `SMS_QUOTA_NEAR_PCT` % ishlatildi.
 * Chegara 0 (cheklanmagan) — ogohlantirish yo'q.
 */
export function quotaAlert(
  used: number,
  limit: number,
): 'near' | 'used' | null {
  if (!(limit > 0)) return null;
  if (used >= limit) return 'used';
  return used * 100 >= limit * SMS_QUOTA_NEAR_PCT ? 'near' : null;
}

/** Aksiya uchun ishlatsa bo'ladigan summa (xizmat SMS zaxirasidan tashqari). */
export function promoSpendable(balance: number, keep: number): number {
  return Math.max(0, Math.round(balance - Math.max(0, keep)));
}

/** Xizmat SMS'ining narxi shu muddatdan keyin aniqlanmasa — taxmin qoladi. */
export const SERVICE_SMS_SETTLE_GIVEUP_HOURS = 72;

/**
 * `status_by_id` javobi → bitta SMS narxi. Hujjatdagi shakl: `data.status`,
 * `data.total_price` (yoki `data.price` × `data.parts_count`). Narx faqat
 * YAKUNIY holatda olinadi (yetdi / yetmadi) — oraliqda (navbatda, ketdi)
 * Eskiz narxi hali 0 bo'lishi mumkin. 0 — «hali ma'lum emas» (hujjat namunasida
 * DELIVERED bilan 0 bor): 0 ni narx deb olsak band qilingan pul to'liq qaytib,
 * SMS'ni platforma to'lardi. `null` — hali emas yoki tanilmadi.
 */
export function parseSmsPrice(raw: unknown): number | null {
  const data = (raw as { data?: Record<string, unknown> } | null)?.data;
  if (!data || typeof data !== 'object') return null;
  const status = String(data.status ?? '')
    .trim()
    .toUpperCase();
  const final = FINAL_SMS_STATUSES.has(status);
  if (!final) return null;
  const total = Number(data.total_price);
  if (data.total_price != null && Number.isFinite(total) && total > 0)
    return total;
  const price = Number(data.price);
  const parts = Number(data.parts_count);
  if (
    Number.isFinite(price) &&
    price > 0 &&
    Number.isFinite(parts) &&
    parts > 0
  ) {
    return price * parts;
  }
  return null;
}

const FINAL_SMS_STATUSES = new Set([
  'DELIVRD',
  'DELIVERED',
  'PARTDELIVERED',
  'UNDELIV',
  'UNDELIVERED',
  'UNDELIVERABLE',
  'EXPIRED',
  'REJECTD',
  'REJECTED',
  'DELETED',
  'FAILED',
]);

/**
 * Xizmat SMS'i balansdan to'lanayotgan korxona (tannarx rejimi yoki tekin qism
 * tugagan) balansi shundan kam bo'lsa rahbarga ogohlantirish. Frontend
 * kartasi ham shu qiymatni oladi (`lowThreshold`).
 */
export const SMS_BALANCE_LOW = 20_000;

/**
 * Rahbarga qaysi ogohlantirish: `empty` — bugun, oxirgi to'ldirishdan KEYIN,
 * SMS balans yetmay ketmagan (`no_balance`), `low` — balans `SMS_BALANCE_LOW` dan kam. Kuniga bittadan.
 */
export function companyBalanceAlert(input: {
  balance: number;
  noBalanceToday: number;
}): 'empty' | 'low' | null {
  if (input.noBalanceToday > 0) return 'empty';
  if (input.balance < SMS_BALANCE_LOW) return 'low';
  return null;
}

/**
 * Eskiz hisobi yetarlimi: korxonalar oldindan to'lagan pul (barcha SMS
 * balanslari jami — 2026-12-05 dan har korxona xizmat SMS'ini ham balansdan
 * to'lashi mumkin) + kirish kodlari zaxirasi + tarifdagi tekin SMS'ning shu
 * oy qolgani (uni ham Cleanet Eskiz'dan to'laydi) Eskiz'da turishi kerak —
 * aks holda korxona to'lagan SMS Eskiz'da pul yo'qligidan ketmaydi.
 * Natija — yetishmayotgan summa (0 — yetarli).
 */
export function eskizShortfall(input: {
  eskiz: number;
  reserve: number;
  prepaidTotal: number;
  /** Tarifdagi tekin SMS'ning shu oy qolgani, Eskiz narxida (2026-12-06). */
  freeLeftCost?: number;
}): number {
  const need =
    Math.max(0, input.reserve) +
    Math.max(0, input.prepaidTotal) +
    Math.max(0, input.freeLeftCost ?? 0);
  return Math.max(0, Math.round(need - input.eskiz));
}

/** Ustamani qo'shib yaxlitlash (so'm, butun). */
export function withMarkup(eskizAmount: number, markupPct: number): number {
  const base = Math.max(0, Number(eskizAmount) || 0);
  return Math.round(base * (1 + Math.max(0, markupPct) / 100));
}

/** Taxminiy narx: qismlar × bir qism narxi (Eskiz) + ustama. */
export function estimatePromoCost(input: {
  parts: number;
  eskizPartPrice: number;
  markupPct: number;
}): number {
  const parts = Math.max(0, Math.floor(input.parts));
  return withMarkup(parts * Math.max(0, input.eskizPartPrice), input.markupPct);
}

export type TopupBlock =
  'disabled' | 'not_allowed' | 'cancelled' | 'too_small' | 'too_large' | null;

/** Eng ko'p bir martada (xato kiritishdan himoya). */
export const SMS_TOPUP_MAX = 50_000_000;

/**
 * Click'dan keyin qaytiladigan sahifa — to'ldirish boshlangan joy. Ro'yxat
 * yopiq: mijoz URL'ini server qabul qilmaydi (ochiq yo'naltirish bo'lmasin).
 */
export const SMS_TOPUP_BACK_PATH = {
  // «SMS» bo'limi (owner 2026-12-06): Hisob, Xabarnomalar, Avtomatik SMS.
  account: '/sms?smsPaid=1',
  promo: '/promo-sms?smsPaid=1',
  auto: '/sms/auto?smsPaid=1',
  // Eski kalitlar — oldingi frontend ochiq turgan bo'lishi mumkin; yangi uyga.
  subscription: '/sms?smsPaid=1',
  sms: '/sms/auto?smsPaid=1',
} as const;
export type SmsTopupBack = keyof typeof SMS_TOPUP_BACK_PATH;
export const SMS_TOPUP_BACKS = Object.keys(
  SMS_TOPUP_BACK_PATH,
) as SmsTopupBack[];

/** Onlayn to'ldirish mumkinmi — sabab bilan. */
export function topupBlock(input: {
  amount: number;
  config: SmsBalanceConfig;
  smsAllowed: boolean;
  contractCancelled: boolean;
}): TopupBlock {
  if (!input.config.topupEnabled) return 'disabled';
  if (input.contractCancelled) return 'cancelled';
  if (!input.smsAllowed) return 'not_allowed';
  if (!(input.amount >= input.config.topupMin)) return 'too_small';
  if (input.amount > SMS_TOPUP_MAX) return 'too_large';
  return null;
}

/**
 * Band qilish mumkinmi: balans yetadimi (manfiyga tushmaydi). `keep` —
 * balansda qolishi shart summa (aksiya xizmat SMS zaxirasini yemaydi).
 */
export function canReserve(balance: number, amount: number, keep = 0): boolean {
  return amount > 0 && balance - Math.max(0, keep) >= amount;
}

/**
 * Yakunlash yozuvi: band − haqiqiy (ustama bilan). Musbat — qaytim,
 * manfiy — qo'shimcha yechim (taxmin past chiqqan). 0 — yozuv kerak emas.
 */
export function settleDelta(
  reserved: number,
  actualWithMarkup: number,
): number {
  return Math.round(Math.max(0, reserved) - Math.max(0, actualWithMarkup));
}

export function money(value: string | number | null | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type LedgerEntry = {
  id: string;
  kind: string;
  amount: number;
  ref: string | null;
  note: string | null;
  at: Date;
};

/**
 * Rahbarga ko'rinadigan tarix: bitta yuborish — bitta qator. Pul hisobida
 * band qilish (`reserve`) haqiqiy yechim, aks holda ikki parallel rassilka bir
 * pulni ikki marta band qilardi; lekin «−814, keyin +55» ikki qatori «olib,
 * qaytarib berdi» deb o'qildi (owner 2026-12-06: «shunchaki ushlab tur»).
 * Shuning uchun: yakunlangani (`settle`) — `spent`, sof narx; hali yakunlanmagani
 * — `held`, band summa; qaytarilgani (`release`) — chiqmaydi, pul joyida.
 * Ledger qatorlari o'zgarmaydi — bu faqat ko'rinish.
 */
export function ledgerRows(entries: LedgerEntry[]) {
  const byRef = new Map<string, LedgerEntry[]>();
  for (const e of entries)
    if (e.ref && ['reserve', 'settle', 'release'].includes(e.kind))
      byRef.set(e.ref, [...(byRef.get(e.ref) ?? []), e]);
  const rows: {
    id: string;
    kind: string;
    amount: number;
    note: string | null;
    at: Date;
    campaignId?: string;
  }[] = [];
  for (const e of entries) {
    const group = e.ref ? byRef.get(e.ref) : undefined;
    if (!group) {
      rows.push({
        id: e.id,
        kind: e.kind,
        amount: e.amount,
        note: e.note,
        at: e.at,
      });
      continue;
    }
    if (e.kind !== 'reserve') continue;
    if (group.some((g) => g.kind === 'release')) continue;
    const settled = group.filter((g) => g.kind === 'settle');
    rows.push({
      id: e.id,
      kind: settled.length ? 'spent' : 'held',
      amount: Math.round(group.reduce((s, g) => s + g.amount, 0)),
      note: e.note,
      at: e.at,
      // Xabarnoma ledger kaliti — jo'natma id'si: qatordan hisobotiga o'tiladi.
      ...(e.ref && UUID_RE.test(e.ref) ? { campaignId: e.ref } : {}),
    });
  }
  return rows;
}

/** Toshkent oyi, `YYYY-MM` (UTC+5, yozgi vaqt yo'q). */
export function tashkentMonth(at: Date): string {
  return new Date(at.getTime() + 5 * 3_600_000).toISOString().slice(0, 7);
}

/** Bir oyda balansdan ketgan xizmat SMS'lari. */
export type ServiceMonth = {
  month: string;
  count: number;
  spent: number;
  at: Date;
};

/**
 * Tarixga buyurtma SMS'larining oylik qatorlarini qo'shadi (yangisidan).
 * Har SMS alohida qator bo'lsa to'ldirishlar ko'rinmay qolardi, umuman
 * bo'lmasa — yig'indi balansga teng chiqmasdi. Tarix kesilgan bo'lsa undan
 * eski oylar ham qo'shilmaydi: aks holda ular orasida teshik bilinmasdi.
 */
export function withServiceMonths<T extends { at: Date }>(
  rows: T[],
  months: ServiceMonth[],
  truncated: boolean,
) {
  const oldest = truncated ? rows[rows.length - 1]?.at : undefined;
  const service = months
    .filter((m) => m.spent !== 0 && (!oldest || m.at >= oldest))
    .map((m) => ({
      id: `service:${m.month}`,
      kind: 'service',
      amount: -m.spent,
      note: null,
      at: m.at,
      month: m.month,
      count: m.count,
    }));
  return [...rows, ...service].sort((a, b) => b.at.getTime() - a.at.getTime());
}
