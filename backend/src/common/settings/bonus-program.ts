/**
 * Mijoz bonus dasturi (`companies.bonus_program`) — rahbar 2026-12-03.
 * Bonus — so'mdagi balans: sovg'a va keshbekdan tushadi, buyurtma
 * summasidan ayriladi. Kassaga tegmaydi: kassaga faqat haqiqiy pul
 * yoziladi, bonus esa buyurtma narxini kamaytiradi (aksiya kabi).
 * Qoidalar va «nega» — `docs/agents/orders/bonus.md`.
 *
 * O'CHIQ holda keladi: rahbar yoqmaguncha mijoz hech narsa ko'rmaydi.
 */
export interface BonusProgram {
  enabled: boolean;
  /** Pul bilan to'langan qismdan qaytadigan foiz (0 — keshbek yo'q). */
  cashbackPercent: number;
  /** Buyurtmaning necha foizini bonus bilan to'lash mumkin. */
  maxPayPercent: number;
  /** Har tushgan bonus necha oy amal qiladi. */
  validMonths: number;
  /** Kabinetga birinchi kirgani uchun (0 — yo'q). */
  kabinetGift: number;
  /** Tug'ilgan kun sovg'asi (0 — yo'q). */
  birthdayGift: number;
  /**
   * Oxirgi marta YOQILGAN payt (server qo'yadi). Keshbek faqat shundan
   * keyin yakunlangan buyurtmalarga — yoqilgan kuni eski buyurtmalarga
   * birdaniga keshbek yog'ilmasin.
   */
  enabledAt: string | null;
  /**
   * Keshbek ISHLAY BOSHLAGAN payt (server qo'yadi): dastur yoqilgan va foiz
   * 0 dan katta bo'lgan kun. `enabledAt` yetmaydi — dastur keshbeksiz yoqilib,
   * foiz oylar keyin qo'yilsa oradagi hamma buyurtmaga bonus yog'ilardi.
   */
  cashbackSince: string | null;
}

export const DEFAULT_BONUS_PROGRAM: BonusProgram = {
  enabled: false,
  cashbackPercent: 3,
  maxPayPercent: 30,
  validMonths: 12,
  kabinetGift: 20_000,
  birthdayGift: 10_000,
  enabledAt: null,
  cashbackSince: null,
};

/** Keshbek hozir ishlaydimi. */
export const cashbackOn = (
  p: Pick<BonusProgram, 'enabled' | 'cashbackPercent'>,
) => p.enabled && p.cashbackPercent > 0;

export const BONUS_LIMITS = {
  cashbackPercent: { min: 0, max: 20 },
  maxPayPercent: { min: 1, max: 100 },
  validMonths: { min: 1, max: 36 },
  gift: { min: 0, max: 1_000_000 },
} as const;

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

/** Bazadagi (eski yoki chala) qiymatni to'liq sozlamaga aylantiradi. */
export function normalizeBonusProgram(raw: unknown): BonusProgram {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<
    Record<keyof BonusProgram, unknown>
  >;
  const d = DEFAULT_BONUS_PROGRAM;
  const L = BONUS_LIMITS;
  const date = (v: unknown) =>
    typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null;
  return {
    enabled: r.enabled === true,
    cashbackPercent: clampInt(
      r.cashbackPercent,
      L.cashbackPercent.min,
      L.cashbackPercent.max,
      d.cashbackPercent,
    ),
    maxPayPercent: clampInt(
      r.maxPayPercent,
      L.maxPayPercent.min,
      L.maxPayPercent.max,
      d.maxPayPercent,
    ),
    validMonths: clampInt(
      r.validMonths,
      L.validMonths.min,
      L.validMonths.max,
      d.validMonths,
    ),
    kabinetGift: clampInt(r.kabinetGift, L.gift.min, L.gift.max, d.kabinetGift),
    birthdayGift: clampInt(
      r.birthdayGift,
      L.gift.min,
      L.gift.max,
      d.birthdayGift,
    ),
    enabledAt: date(r.enabledAt),
    // Eski sozlamada bu maydon yo'q — keshbek dastur bilan birga yoqilgan.
    cashbackSince: date(r.cashbackSince) ?? date(r.enabledAt),
  };
}
