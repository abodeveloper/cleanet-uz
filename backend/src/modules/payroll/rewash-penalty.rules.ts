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
 * «Limit + jarima» ODDIY qoida: xodimning OXIRGI N ta ishida K tagacha
 * qaytish bepul, undan keyingisiga jarima. N va K ni korxona sozlaydi.
 *
 * Nega oyga emas, ISHGA bog'langan: «oyiga 3 tasi bepul» 600 ta va 40 ta
 * gilam yuvgan ikki yuvuvchiga bir xil limit berardi — ko'p ishlagan odam
 * jazolanardi (0,5% va 7,5% bir xil baholanardi). Oxirgi N ta ish oynasi
 * qaytishni ish HAJMIGA nisbatan o'lchaydi.
 *
 * Shu bilan birga qaror QAYTISH PAYTIDA qilinadi va orqaga o'zgarmaydi
 * (yuqoridagi `RATE_THRESHOLD` xatosi takrorlanmaydi): oyna «hozirgacha
 * bajarilgan oxirgi N ta ish» — keyingi ish uni siljitadi, lekin
 * allaqachon yozilgan jarimaga tegmaydi. Natija ish yozuviga muhrlanadi
 * (`rewash_window_ordinal`).
 *
 * «Ish» = ish YOZUVI (yuvish, qadoqlash, joyida yuvish): jamoa bo'lib
 * yuvilgan gilam har ishtirokchida bitta ish, qayta yuvilgan gilam esa
 * yangi ish. Dona bo'yicha — m² bo'yicha emas.
 *
 * «Bir martalik» (`FLAT_IF_ANY`) rejimi ham OLIB TASHLANGAN: u ham oylik
 * sanoq edi. Eski versiyalar «Limit + jarima» kabi o'qiladi.
 *
 * Bu «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB istisno: jarima
 * baribir o'chiq holda keladi (`rewash_penalty_enabled = false`).
 */
export const DEFAULT_REWASH_MODE = RewashPenaltyMode.FREE_QUOTA;
export const DEFAULT_REWASH_FREE_QUOTA = 2;
export const DEFAULT_REWASH_WINDOW = 100;
/** Oyna chegaralari — DTO va oyna shu sonlarni ishlatadi. */
export const MAX_REWASH_WINDOW = 1000;

/** «Qayta yuvish» sahifasining HISOBOT oyi (limit emas — u ishga bog'liq). */
export function rewashMonthStart(at: Date): Date {
  return businessMonthStartUtc(at);
}

/** Saqlangan rejim — hisobda amal qiladigan rejimga (eskilari bekor). */
export function effectiveRewashMode(mode: RewashPenaltyMode): RewashPenaltyMode {
  if (mode === RewashPenaltyMode.FLAT_IF_ANY) return RewashPenaltyMode.FREE_QUOTA;
  if (mode === RewashPenaltyMode.RATE_THRESHOLD) return RewashPenaltyMode.PER_RETURN;
  return mode;
}

/**
 * Shu qaytarish uchun jarima yozilishi kerakmi.
 *
 * @param returnsBefore xodimning oxirgi N ta ishi ichidagi BOSHQA
 *   qaytishlar soni (joriysisiz)
 */
export function isReturnChargeable(input: {
  mode: RewashPenaltyMode;
  freeQuota: number;
  returnsBefore: number;
}): boolean {
  const quota = Math.max(0, Math.floor(Number(input.freeQuota) || 0));
  if (effectiveRewashMode(input.mode) === RewashPenaltyMode.FREE_QUOTA) {
    return input.returnsBefore >= quota;
  }
  return true;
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
  windowSize: number;
}): string {
  if (!rule.enabled) {
    return "Jarima qo'llanmaydi — qaytgan buyum uchun faqat to'langan ish haqi qaytariladi";
  }
  if (effectiveRewashMode(rule.mode) === RewashPenaltyMode.FREE_QUOTA && rule.freeQuota > 0) {
    return `Oxirgi ${rule.windowSize} ta ishingizda ${rule.freeQuota} tagacha qaytish kechiriladi, ${rule.freeQuota + 1}-sidan jarima`;
  }
  return 'Har bir qaytgan buyum uchun jarima';
}
