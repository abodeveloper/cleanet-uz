/**
 * Xodim mijozga beradigan sovg'a — sof qoidalar (spec bilan qotirilgan).
 * Rahbar 2026-12-03: norozi mijozga uzr sifatida keyingi buyurtmaga
 * chegirma yoki bonus. Qoida — `docs/agents/orders/bonus.md`.
 */

/** Nima uchun — mijozga boradigan matn shundan tanlanadi. */
export const GIFT_REASONS = [
  'unhappy',
  'late',
  'damaged',
  'loyal',
  'other',
] as const;
export type GiftReason = (typeof GIFT_REASONS)[number];

export const GIFT_REWARD_TYPES = ['percent', 'amount'] as const;
export type GiftRewardType = (typeof GIFT_REWARD_TYPES)[number];

/**
 * Chegaralar. Foiz — bonus dasturidagi «buyurtmaning ko'pi bilan N%»
 * (`maxPayPercent`): bitta korxonada «qancha kechirish mumkin» ikki xil
 * bo'lmasin. Summa — qo'pol xatoga to'siq (bir nol ortiqcha).
 */
export const GIFT_LIMITS = {
  amountMin: 1_000,
  amountMax: 500_000,
  daysMin: 7,
  daysMax: 365,
  monthsMax: 12,
} as const;

/**
 * Chegirma qancha yashaydi: kalendar oyi (`months`), kun (eski ochiq turgan
 * sahifalar) yoki `null` — muddatsiz. Standart 6 oy: gilam yiliga 1–2 marta
 * yuviladi, ilgarigi 1 oy bilan sovg'a ishlatilmay kuyardi (2026-12-24).
 */
export type GiftTerm = { months: number } | { days: number } | null;
export const GIFT_DEFAULT_TERM: GiftTerm = { months: 6 };

export type GiftInput =
  | {
      kind: 'discount';
      rewardType: GiftRewardType;
      rewardValue: number;
      term: GiftTerm;
    }
  | { kind: 'bonus'; amount: number };

/** Xato matni yoki `null` (yaroqli). */
export function giftInputError(
  input: GiftInput,
  ctx: { maxPercent: number; bonusEnabled: boolean },
): string | null {
  if (input.kind === 'bonus') {
    if (!ctx.bonusEnabled) return 'Bonus dasturi o‘chiq';
    if (
      !Number.isFinite(input.amount) ||
      input.amount < GIFT_LIMITS.amountMin ||
      input.amount > GIFT_LIMITS.amountMax
    ) {
      return `Bonus ${GIFT_LIMITS.amountMin}–${GIFT_LIMITS.amountMax} so‘m bo‘lishi kerak`;
    }
    return null;
  }
  const v = input.rewardValue;
  if (!Number.isFinite(v) || v <= 0) return 'Chegirmani kiriting';
  if (input.rewardType === 'percent') {
    if (!Number.isInteger(v) || v > ctx.maxPercent) {
      return `Chegirma ko‘pi bilan ${ctx.maxPercent}%`;
    }
  } else if (v < GIFT_LIMITS.amountMin || v > GIFT_LIMITS.amountMax) {
    return `Chegirma ${GIFT_LIMITS.amountMin}–${GIFT_LIMITS.amountMax} so‘m bo‘lishi kerak`;
  }
  const term = input.term;
  if (term && 'months' in term) {
    if (
      !Number.isInteger(term.months) ||
      term.months < 1 ||
      term.months > GIFT_LIMITS.monthsMax
    ) {
      return `Muddat 1–${GIFT_LIMITS.monthsMax} oy`;
    }
  } else if (
    term &&
    (!Number.isInteger(term.days) ||
      term.days < GIFT_LIMITS.daysMin ||
      term.days > GIFT_LIMITS.daysMax)
  ) {
    return `Muddat ${GIFT_LIMITS.daysMin}–${GIFT_LIMITS.daysMax} kun`;
  }
  return null;
}

/**
 * Tugash payti: Toshkent kunining oxiri (23:59). Oy — kalendar oyi:
 * 24-dekabr + 6 oy → 24-iyun; 31-avgust + 6 oy → fevralning oxirgi kuni.
 * Ekrandagi sana ham shu qoidada (`giftUntil`, frontend `gift-draft.ts`).
 */
export function giftExpiresAt(from: Date, term: GiftTerm): Date | null {
  if (!term) return null;
  const local = new Date(from.getTime() + 5 * 3600_000);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  const end =
    'days' in term
      ? Date.UTC(y, m, d + term.days, 23, 59, 59)
      : Date.UTC(
          y,
          m + term.months,
          Math.min(
            d,
            new Date(Date.UTC(y, m + term.months + 1, 0)).getUTCDate(),
          ),
          23,
          59,
          59,
        );
  return new Date(end - 5 * 3600_000);
}

/**
 * Mijozga xabar sarlavhasi. Ichki sabab (kechikish, shikastlanish)
 * mijozga AYTILMAYDI — faqat ohang: uzr yoki rahmat. Xodim izohi ham
 * ketmaydi.
 */
export function giftHeadline(reason: GiftReason, lang: 'uz' | 'ru'): string {
  const apology =
    reason === 'unhappy' || reason === 'late' || reason === 'damaged';
  if (apology) {
    return lang === 'uz'
      ? 'Noqulaylik uchun uzr so‘raymiz'
      : 'Приносим извинения за неудобство';
  }
  if (reason === 'loyal') {
    return lang === 'uz'
      ? 'Biz bilan bo‘lganingiz uchun rahmat'
      : 'Спасибо, что вы с нами';
  }
  return lang === 'uz' ? 'Sizga sovg‘a' : 'Подарок для вас';
}
