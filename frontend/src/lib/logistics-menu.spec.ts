import { describe, expect, it } from 'vitest';
import { getNavItems } from './role-access';

const FLAGS = { logisticsMap: true, logisticsPages: true, vehicles: true };

function group(role: Parameters<typeof getNavItems>[0], key: string) {
  const items = getNavItems(role, undefined, undefined, FLAGS) as { labelKey: string; children?: { to: string }[] }[];
  return items.find((i) => i.labelKey === key)?.children?.map((c) => c.to) ?? [];
}

describe('Logistika menyusi', () => {
  it('gilam yo‘li Logistikada, sex ishi «Ish jarayoni» da', () => {
    expect(group('company_admin', 'nav.operationsLogistics')).toEqual([
      '/operations/logistics',
      '/operations/logistics/map',
      '/ready-orders',
      '/dispatch',
      '/intake',
      '/returned-orders',
      '/failed-visits',
      '/vehicles',
    ]);
    const workshop = group('company_admin', 'nav.operations');
    expect(workshop).not.toContain('/intake');
    expect(workshop).not.toContain('/dispatch');
    expect(workshop).not.toContain('/ready-orders');
  });

  it('bayroq uzatilmasa yangi sahifalar chiqmaydi (mobil)', () => {
    const items = getNavItems('company_admin', undefined, undefined, {}) as { children?: { to: string }[] }[];
    const all = items.flatMap((i) => i.children ?? []).map((c) => c.to);
    expect(all).not.toContain('/returned-orders');
    expect(all).not.toContain('/failed-visits');
  });
});
