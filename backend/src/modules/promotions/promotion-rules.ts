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
  inactive: 'Bu aksiya to‘xtatilgan',
  not_started: 'Aksiya hali boshlanmagan',
  expired: 'Aksiya muddati tugagan',
  limit_reached: 'Aksiya limiti tugagan',
  customer_limit: 'Bu mijoz aksiyadan allaqachon foydalangan',
  not_new_customer: 'Aksiya faqat yangi mijozlar uchun',
  order_closed: 'Yopilgan yoki bekor qilingan buyurtmaga aksiya qo‘shilmaydi',
  already_applied: 'Buyurtmada aksiya bor — avval uni olib tashlang',
};
