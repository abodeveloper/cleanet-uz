import { isAxiosError } from 'axios';
import type { CustomerAppPromo, CustomerAppPromoRejection } from '@/modules/customer-app';
import { promotionRewardText } from '@/modules/promotions';
import { money, type T } from './shared';

/** Tekshirilgan kod — yuborishda server yana tekshiradi. */
export type CheckedPromo = { code: string; promotion: CustomerAppPromo };

/** «20% chegirma, ko‘pi bilan 100 000 so‘m» — xodim ekrani bilan bir matn. */
export function promoReward(t: T, p: CustomerAppPromo): string {
  return promotionRewardText(p, t, (v) => money(t, v));
}

/** Server rad etgan sabab (yuborishda) — `code: 'promo_rejected'`. */
export function promoRejectionOf(e: unknown): CustomerAppPromoRejection | null {
  if (!isAxiosError(e)) return null;
  const data = e.response?.data as { code?: string; reason?: CustomerAppPromoRejection } | undefined;
  return data?.code === 'promo_rejected' ? (data.reason ?? 'not_found') : null;
}

/**
 * Taxminiy narxdan kod qancha tushiradi — server `computePromoDeduction`
 * bilan bir qoida (foiz → `maxDiscount` bilan cheklangan, summa → narxdan
 * oshmaydi, narx `minOrderAmount` dan kichik bo'lsa — chegirma yo'q).
 * Yakuniysi o'lchangach serverda hisoblanadi.
 */
export function promoDiscount(estimate: number, p: CustomerAppPromo): number {
  if (estimate <= 0) return 0;
  const min = promoMinOrder(p);
  if (min != null && estimate < min) return 0;
  const value = Number(p.rewardValue) || 0;
  let d = p.rewardType === 'percent' ? (estimate * value) / 100 : value;
  const cap = p.maxDiscount == null ? null : Number(p.maxDiscount);
  if (cap != null && cap > 0) d = Math.min(d, cap);
  return Math.round(Math.min(Math.max(d, 0), estimate));
}

/** Eng kam buyurtma summasi (yo'q yoki 0 — `null`). */
export function promoMinOrder(p: CustomerAppPromo): number | null {
  const min = p.minOrderAmount == null ? 0 : Number(p.minOrderAmount);
  return min > 0 ? min : null;
}
