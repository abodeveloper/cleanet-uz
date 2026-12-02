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
