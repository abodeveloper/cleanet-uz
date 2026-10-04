import { UserRole, WorkLogRole } from '../../common/enums';
import { RewashPenaltyMode } from '../../entities/payroll-settings.entity';
import { roundMoney } from '../../common/utils/money.util';
import { businessMonthStartUtc } from '../../common/utils/business-time.util';

/**
 * Qayta yuvish jarimasi — SOF qoidalar.
 *
 * Jarima gilam QAYTARILGAN paytda yoziladi, davr yopilishini kutmaydi.
 * Shuning uchun har qoida faqat «shu paytgacha nima bo'lgan?» degan
 * savolga qaraydi va ORQAGA o'zgarmaydi: bugun jarimali deb topilgan
 * qaytarish ertaga ham jarimali qoladi.
 *
 * Aynan shu sababdan `RATE_THRESHOLD` (qaytarish foizi) qoida sifatida
 * ishlatilmaydi: u keyin bajarilgan ishga qarab o'zgaradi — bugun 2/4 =
 * 50% bo'lgan yuvuvchi ertasiga 50 ta gilam yuvsa 4% ga tushardi, ya'ni
 * allaqachon yozilgan jarimani qaytarib olish kerak bo'lardi. Qiymat
 * enumda TARIX uchun qoladi (eski yopilgan davrlar), lekin yangi
 * hisobda `PER_RETURN` kabi ishlaydi. Qaytarish foizi endi JARIMA emas,
 * hisobotdagi SIFAT ko'rsatkichi.
 */

/**
 * Sanoq oynasi — KALENDAR oyi (ish haqi davri emas, ataylab).
 *
 * Nega davr emas: jarima qaytarish PAYTIDA yoziladi, davr esa o'sha
 * paytda hali mavjud emas — uning chegarasini kimdir yopganda belgilaydi.
 * Bundan tashqari oyna davrga bog'lansa, «N ta bepul» ning ma'nosi
 * rahbar yopish ritmini o'zgartirgani zahoti jimgina o'zgarardi
 * (haftalik yopishda oyiga 12+ ta bepul bo'lib ketardi).
 *
 * Chegara BIZNES mintaqasida (Tashkent 1-kun 00:00): jarayon UTC'da
 * ishlaydi, shuning uchun uni qo'lda hisoblash oy boshini 5 soatga
 * siljitardi.
 */
/**
 * ODATIY qoida — «Limit + jarima»: oyning birinchi N tasi bepul, undan
 * keyingilariga jarima. Har qaytarishga jarima («Har biriga») bir marta
 * adashgan yangi xodimni ham jazolaydi; limit esa xato bilan TAKRORIY
 * xatoni ajratadi — rahbar so'ragan odatiy ish tartibi shu.
 *
 * Bu «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB istisno: jarima
 * baribir o'chiq holda keladi (`rewash_penalty_enabled = false`), ya'ni
 * yoqilgan zahoti shu rejim bilan boshlanadi.
 */
export const DEFAULT_REWASH_MODE = RewashPenaltyMode.FREE_QUOTA;
export const DEFAULT_REWASH_FREE_QUOTA = 3;

export function rewashMonthStart(at: Date): Date {
  return businessMonthStartUtc(at);
}

/**
 * Shu qaytarish uchun jarima yozilishi kerakmi.
 *
 * @param returnsBefore shu oyda SHU xodimning oldingi qaytarishlari soni
 * @param chargedBefore shulardan jarima yozilganlari soni
 */
export function isReturnChargeable(input: {
  mode: RewashPenaltyMode;
  freeQuota: number;
  returnsBefore: number;
  chargedBefore: number;
}): boolean {
  const quota = Math.max(0, Math.floor(Number(input.freeQuota) || 0));
  switch (input.mode) {
    case RewashPenaltyMode.FREE_QUOTA:
      // Oyning birinchi N tasi bepul.
      return input.returnsBefore >= quota;
    case RewashPenaltyMode.FLAT_IF_ANY: {
      // Oyda kamida N ta bo'lsa — BIR MARTA. Shuning uchun N-chisida
      // yoziladi va undan keyin takrorlanmaydi.
      const need = Math.max(1, quota || 1);
      return input.chargedBefore === 0 && input.returnsBefore + 1 >= need;
    }
    default:
      return true;
  }
}

/** Mijoz qaytardimi (sexdan tashqari) — split shunga qarab boshqacha. */
export function isClientRewashReturn(returnedByRole: string | null): boolean {
  if (!returnedByRole) return true;
  return (
    returnedByRole !== UserRole.WASHER && returnedByRole !== UserRole.PACKAGER
  );
}

export interface RewashSplit {
  washerPct: number;
  packagerPct: number;
}

export function resolveRewashSplit(
  settings: {
    rewashSplitClientWasherPercent?: string | number | null;
    rewashSplitInternalWasherPercent?: string | number | null;
  },
  isClient: boolean,
): RewashSplit {
  const raw = Number(
    isClient
      ? settings.rewashSplitClientWasherPercent
      : settings.rewashSplitInternalWasherPercent,
  );
  const washerPct = Math.min(
    100,
    Math.max(0, Number.isFinite(raw) ? raw : isClient ? 60 : 100),
  );
  return { washerPct, packagerPct: 100 - washerPct };
}

interface SplittableLog {
  id: string;
  role: WorkLogRole;
  share: string | number;
}

/**
 * Bitta qaytarish summasini yuvuvchi/qadoqlovchi o'rtasida split qilib,
 * har rol ichida `share` bo'yicha taqsimlaydi.
 * Rol bo'sh bo'lsa — ulush ikkinchi rolga o'tadi (jami saqlanadi).
 */
export function distributeRewashEventAmount(
  logs: SplittableLog[],
  baseAmount: number,
  split: RewashSplit,
): Map<string, number> {
  const out = new Map<string, number>();
  const washers = logs.filter((l) => l.role === WorkLogRole.WASHER);
  const packagers = logs.filter((l) => l.role === WorkLogRole.PACKAGER);

  let washerPool = (baseAmount * split.washerPct) / 100;
  let packagerPool = (baseAmount * split.packagerPct) / 100;

  if (!washers.length && packagers.length) {
    packagerPool = baseAmount;
    washerPool = 0;
  } else if (!packagers.length && washers.length) {
    washerPool = baseAmount;
    packagerPool = 0;
  }

  allocatePoolByShare(washers, washerPool, out);
  allocatePoolByShare(packagers, packagerPool, out);
  return out;
}

function allocatePoolByShare(
  logs: SplittableLog[],
  pool: number,
  out: Map<string, number>,
) {
  if (!logs.length || pool <= 0) {
    for (const l of logs) out.set(l.id, 0);
    return;
  }
  const shares = logs.map((l) => Math.max(0, Number(l.share) || 0));
  const total = shares.reduce((s, v) => s + v, 0);
  if (total <= 0) {
    // Ulush yozilmagan eski yozuv — teng bo'linadi.
    const each = roundMoney(pool / logs.length);
    logs.forEach((l, i) => {
      out.set(l.id, i === logs.length - 1 ? roundMoney(pool - each * i) : each);
    });
    return;
  }
  let assigned = 0;
  logs.forEach((l, i) => {
    const isLast = i === logs.length - 1;
    // Oxirgisiga qoldiq beriladi — tiyin yo'qolmasin.
    const value = isLast
      ? roundMoney(pool - assigned)
      : roundMoney((pool * shares[i]) / total);
    assigned = roundMoney(assigned + value);
    out.set(l.id, value);
  });
}

/**
 * Bitta QAYTARISH yozuvlari — eng oxirgi `returned_at` bilan bir soniyada
 * yopilganlari (bir qaytarishda yuvuvchi va qadoqlovchi yozuvlari birga
 * yopiladi). Eski qaytarishlar — ular o'z paytida hisoblangan.
 */
export function latestReturn<T extends { returnedAt: Date | null }>(logs: T[]): T[] {
  const sec = (l: T) => Math.floor((l.returnedAt?.getTime() ?? 0) / 1000);
  const last = Math.max(...logs.map(sec));
  return logs.filter((l) => sec(l) === last);
}

/**
 * Qoidaning o'zbekcha jumlasi — FAQAT Telegram/push matni uchun. Ilovadagi
 * matn frontendda foydalanuvchi tilida (`rewashRuleSentence`) yig'iladi.
 */
export function rewashRuleSentenceUz(rule: {
  enabled: boolean;
  mode: RewashPenaltyMode;
  freeQuota: number;
}): string {
  if (!rule.enabled) {
    return "Jarima qo'llanmaydi — qaytgan buyum uchun faqat to'langan ish haqi qaytariladi";
  }
  if (rule.mode === RewashPenaltyMode.FREE_QUOTA && rule.freeQuota > 0) {
    return `Har oyning dastlabki ${rule.freeQuota} ta qaytishi kechiriladi, ${rule.freeQuota + 1}-sidan jarima`;
  }
  if (rule.mode === RewashPenaltyMode.FLAT_IF_ANY) {
    return `Oyda ${Math.max(1, rule.freeQuota)} ta qaytish to'planganda bir martalik jarima`;
  }
  return 'Har bir qaytgan buyum uchun jarima';
}
