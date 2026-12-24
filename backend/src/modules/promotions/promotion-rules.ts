import type { Promotion } from '../../entities/promotion.entity';

/**
 * Aksiyani buyurtmaga bog'lab bo'lmaslik sabablari. Kod (matn emas) —
 * ekran va bot har tilda o'zi yozadi.
 */
export type PromotionRejection =
  | 'not_found'
  | 'inactive'
  | 'not_started'
  | 'expired'
  | 'limit_reached'
  | 'customer_limit'
  | 'not_new_customer'
  /** Shaxsiy promokod boshqa mijozniki — faqat xodimga aytiladi. */
  | 'other_customer'
  | 'order_closed'
  | 'already_applied';

/** Kod har doim shu ko'rinishda saqlanadi va qidiriladi (katta-kichik farqsiz). */
export function normalizePromoCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export interface PromotionUsage {
  /** Shu aksiya ishlatilgan buyurtmalar (bekor qilinganlar va bo'linma bolalari KIRMAYDI). */
  total: number;
  /** Shu mijozda. */
  byCustomer: number;
  /** Mijozning boshqa (bekor qilinmagan) buyurtmalari bormi. */
  customerHasOtherOrders: boolean;
}

/**
 * Aksiya shu paytda shu mijozga berilishi mumkinmi — sof qoida (bazasiz).
 * Muddat va limit faqat BOG'LASHDA tekshiriladi: bog'langan aksiya keyin
 * muddati o'tsa ham buyurtmada qoladi (mijozga va'da berilgan).
 */
export function checkPromotionEligible(
  promotion: Pick<
    Promotion,
    | 'isActive'
    | 'startsAt'
    | 'endsAt'
    | 'totalLimit'
    | 'perCustomerLimit'
    | 'newCustomersOnly'
  >,
  usage: PromotionUsage,
  now: Date,
): PromotionRejection | null {
  if (!promotion.isActive) return 'inactive';
  if (promotion.startsAt && now < promotion.startsAt) return 'not_started';
  if (promotion.endsAt && now >= promotion.endsAt) return 'expired';
  if (promotion.totalLimit != null && usage.total >= promotion.totalLimit) {
    return 'limit_reached';
  }
  if (
    promotion.perCustomerLimit != null &&
    usage.byCustomer >= promotion.perCustomerLimit
  ) {
    return 'customer_limit';
  }
  if (promotion.newCustomersOnly && usage.customerHasOtherOrders) {
    return 'not_new_customer';
  }
  return null;
}

/** Aksiya to'liq shakli tekshiruvi uchun maydonlar (saqlashdan oldin). */
export interface PromotionShape {
  kind: string;
  code: string | null;
  rewardType: string;
  rewardValue: number;
  maxDiscount: number | null;
  minOrderAmount: number | null;
  startsAt: Date | null;
  endsAt: Date | null;
  channels: string[] | null;
  referrerRewardAmount?: number | null;
  referrerValidDays?: number | null;
}

/**
 * Saqlanadigan aksiya mantiqan to'g'rimi. Xato matni o'zbekcha — u
 * rahbarga formada ko'rinadi (DTO faqat tur va chegarani tekshiradi).
 */
export function promotionShapeError(p: PromotionShape): string | null {
  if (p.kind === 'code' && !p.code) return 'Promokodni kiriting';
  if (p.kind === 'channel' && !p.channels?.length) {
    return 'Kamida bitta kanalni tanlang (bot yoki ilova)';
  }
  if (p.kind === 'referral') {
    if (!p.referrerRewardAmount || p.referrerRewardAmount <= 0) {
      return 'Taklif qilganga chegirma summasini kiriting';
    }
    if (
      !p.referrerValidDays ||
      p.referrerValidDays < 1 ||
      p.referrerValidDays > 365
    ) {
      return 'Mukofot muddati 1–365 kun bo‘lsin';
    }
  }
  if (p.rewardType === 'percent' && p.rewardValue > 100) {
    return 'Foiz 100 dan oshmaydi';
  }
  if (p.rewardType === 'amount' && p.maxDiscount != null) {
    return '«Ko‘pi bilan» faqat foizli chegirmada bo‘ladi';
  }
  if (p.startsAt && p.endsAt && p.endsAt <= p.startsAt) {
    return 'Tugash sanasi boshlanishdan keyin bo‘lsin';
  }
  return null;
}

export type PromotionStatus =
  'active' | 'paused' | 'scheduled' | 'ended' | 'limit_reached';

/** Ro'yxatdagi holat — so'z bilan («Faol», «Tugagan» …). */
export function promotionStatus(
  p: Pick<Promotion, 'isActive' | 'startsAt' | 'endsAt' | 'totalLimit'>,
  used: number,
  now: Date,
): PromotionStatus {
  if (p.endsAt && now >= p.endsAt) return 'ended';
  if (p.totalLimit != null && used >= p.totalLimit) return 'limit_reached';
  if (!p.isActive) return 'paused';
  if (p.startsAt && now < p.startsAt) return 'scheduled';
  return 'active';
}

/**
 * Rad etish matni (o'zbekcha, API javobidagi `message`). Ekran o'z tilida
 * `reason` kodidan yozadi; bu — boshqa mijozlar (bot, AI) uchun zaxira.
 */
export const PROMOTION_REJECTION_TEXT: Record<PromotionRejection, string> = {
  not_found: 'Bunday promokod yo‘q',
  inactive: 'Bu promokod endi ishlamaydi',
  not_started: 'Aksiya hali boshlanmagan',
  expired: 'Promokod muddati tugagan',
  limit_reached: 'Aksiya limiti tugagan',
  customer_limit: 'Mijoz bu promokoddan foydalanib bo‘lgan',
  not_new_customer: 'Aksiya faqat yangi mijozlar uchun',
  other_customer: 'Bu promokod boshqa mijozga berilgan',
  order_closed: 'Yopilgan yoki bekor qilingan buyurtmaga aksiya qo‘shilmaydi',
  already_applied: 'Buyurtmada aksiya bor — avval uni olib tashlang',
};

/**
 * SMS matnidagi aksiya kodi (jo'natmani aksiyaga bog'lash uchun). Matn
 * so'zlarga bo'linadi va har so'z kod ko'rinishida solishtiriladi — «BAHOR20»
 * «BAHOR2026» ichida topilmasin. Bir nechta bo'lsa — matnda birinchisi.
 * Rejected: jo'natma formasida «Qaysi aksiya?» maydoni — matn o'zgarmas, kod
 * baribir unda yozilgan, qo'shimcha tanlov faqat xato manbai bo'lardi.
 */
export function promoCodeInText(
  text: string,
  codes: readonly string[],
): string | null {
  if (!codes.length) return null;
  const known = new Set(codes.map(normalizePromoCode));
  for (const word of text.split(/[^A-Za-z0-9_-]+/)) {
    const w = normalizePromoCode(word.replace(/^[-_]+|[-_]+$/g, ''));
    if (w.length >= 3 && known.has(w)) return w;
  }
  return null;
}

/**
 * «SMS'dan keyin»: aksiya SMS'ini olgan mijoz shu kun ichida kodni
 * ishlatsa. Bu SABAB emas, ketma-ketlik — ekran «SMS olib keldi» demaydi.
 */
export const PROMO_SMS_ATTRIBUTION_DAYS = 30;

/** SMS mijozga ketgan deb sanaladigan holatlar (`PromoSmsDeliveryStatus`). */
export const PROMO_SMS_SENT_STATUSES = ['submitted', 'delivered'] as const;

/**
 * `order_promotions op` qatori SMS'dan keyin kelganmi — SQL sharti. Parametr
 * yo'q: kun soni va holatlar o'zgarmas (yuqoridagi konstantalar).
 */
export const PROMO_SMS_ATTRIBUTION_SQL = `EXISTS (
  SELECT 1 FROM promo_sms_deliveries d
    JOIN promo_sms_campaigns c ON c.id = d.campaign_id
   WHERE c.promotion_id = op.promotion_id
     AND d.customer_id = op.customer_id
     AND d.status IN (${PROMO_SMS_SENT_STATUSES.map((s) => `'${s}'`).join(', ')})
     AND d.submitted_at <= op.created_at
     AND op.created_at < d.submitted_at + interval '${PROMO_SMS_ATTRIBUTION_DAYS} days')`;
