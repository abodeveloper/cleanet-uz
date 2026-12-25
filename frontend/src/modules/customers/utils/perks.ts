import { formatMoney } from '@/lib/number-format';
import type { CustomerPerks } from '../types/customer.types';

/** «10% chegirma» yoki «20 000 so'm chegirma». */
export function perkGiftValue(
  g: Pick<CustomerPerks['gifts'][number], 'rewardType' | 'rewardValue'>,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  return t('customers.perks.discount', {
    value: g.rewardType === 'percent' ? `${g.rewardValue}%` : formatMoney(g.rewardValue),
  });
}

/** Ko'rsatadigan narsa bormi — bo'sh qator chizilmasin. */
export const hasPerks = (p: CustomerPerks) => p.bonus > 0 || p.gifts.length > 0 || p.debt > 0;
