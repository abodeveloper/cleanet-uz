import { describe, expect, it } from 'vitest';
import { getNavItems } from './role-access';

const FLAGS = { logisticsMap: true, logisticsPages: true, vehicles: true };

function group(role: Parameters<typeof getNavItems>[0], key: string) {
  const items = getNavItems(role, undefined, undefined, FLAGS) as { labelKey: string; children?: { to: string }[] }[];
  return items.find((i) => i.labelKey === key)?.children?.map((c) => c.to) ?? [];
}

describe('Sex va Logistika menyusi', () => {
  it('«Sex» — gilam sex ichida, oqim tartibida', () => {
    expect(group('company_admin', 'nav.operations')).toEqual([
      '/intake',
      '/returned-orders',
      '/workshop/wash',
      '/workshop/pack',
      '/warehouse',
      '/dispatch',
    ]);
  });

  it('«Logistika» — sex bilan mijoz orasida, bitta xarita', () => {
    expect(group('company_admin', 'nav.operationsLogistics')).toEqual([
      '/ready-orders',
      '/operations/logistics',
      '/operations/logistics/map',
      '/vehicles',
    ]);
  });

  it('«Bajarilmagan ishlar» alohida band emas — taxtadagi muammolarda', () => {
    const items = getNavItems('company_admin', undefined, undefined, FLAGS) as { children?: { to: string }[] }[];
    const all = items.flatMap((i) => i.children ?? []).map((c) => c.to);
    expect(all).not.toContain('/failed-visits');
  });

  it('bayroq uzatilmasa yangi sahifalar chiqmaydi (mobil)', () => {
    const items = getNavItems('company_admin', undefined, undefined, {}) as { children?: { to: string }[] }[];
    const all = items.flatMap((i) => i.children ?? []).map((c) => c.to);
    expect(all).not.toContain('/returned-orders');
  });
});
