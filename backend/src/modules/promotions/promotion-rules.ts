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
