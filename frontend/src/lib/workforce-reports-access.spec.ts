import { describe, expect, it } from 'vitest';
import {
  canAccessOpsReports,
  canAccessRoute,
  canAccessWorkforceReports,
  getNavItems,
  isNavGroup,
} from '@/lib/role-access';

/**
 * Guard: XODIMLAR STATISTIKASI kassirga ham ochiq.
 *
 * Kassir xodimga pul beradi va «nima uchun shuncha?» degan savolga javob
 * berishi kerak — javob esa shu hisobotda. Ilgari u ish haqi oynasidagi
 * «Ish statistikasi» tugmasini bosar, marshrut esa uni to'sib qo'yardi:
 * tugma bor, ortida hech narsa yo'q.
 *
 * Qolgan hisobotlar (buyurtma/xizmat/mijoz/moliya) o'z doirasida qoladi —
 * bu yerda faqat BITTA bo'lim kengaytirilgan.
 */
describe('xodimlar statistikasi — kassirga ochiq', () => {
  it('kassir xodimlar hisobotiga kiradi', () => {
    expect(canAccessWorkforceReports('cashier')).toBe(true);
    expect(canAccessRoute('cashier', '/reports/workforce')).toBe(true);
    expect(canAccessRoute('cashier', '/reports/workforce/abc')).toBe(true);
  });

  it('lekin qolgan hisobotlar kassirga yopiq', () => {
    expect(canAccessOpsReports('cashier')).toBe(false);
    for (const path of [
      '/reports/overview',
      '/reports/orders',
      '/reports/services',
      '/reports/customers',
      '/reports/finance',
    ]) {
      expect(canAccessRoute('cashier', path)).toBe(false);
    }
  });

  it('rahbar va menejerda avvalgidek', () => {
    expect(canAccessWorkforceReports('company_admin')).toBe(true);
    expect(canAccessWorkforceReports('manager')).toBe(true);
  });

  it('ishlab chiqarish rollariga ochilmaydi', () => {
    for (const role of ['washer', 'packager', 'driver', 'operator'] as const) {
      expect(canAccessWorkforceReports(role)).toBe(false);
      expect(canAccessRoute(role, '/reports/workforce')).toBe(false);
    }
  });

  it('kassir menyusida bandi bor — aks holda topib bo‘lmasdi', () => {
    const flat = getNavItems('cashier').flatMap((item) =>
      isNavGroup(item) ? item.children : [item],
    );
    expect(flat.some((i) => i.to === '/reports/workforce')).toBe(true);
  });
});
