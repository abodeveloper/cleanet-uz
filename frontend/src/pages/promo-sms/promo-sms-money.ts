import type { PromoSmsOverview } from '@/modules/promo-sms';

/** Balansning uyi — «Obuna»; `topup=1` to'ldirish oynasini ochadi. */
export const PROMO_TOPUP_URL = '/settings?tab=subscription&topup=1';

/** Balans necha aksiya SMS'iga yetadi — xizmat zaxirasidan tashqari (server `spendable`). */
export function promoSmsLeft(o: PromoSmsOverview | undefined): number {
  if (!o?.partCost) return 0;
  return Math.max(0, Math.floor((o.spendable ?? o.balance) / o.partCost));
}
