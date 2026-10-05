import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { MONEY_GUIDE, guideFor } from './money-guide';

/**
 * Moliya yo'riqnomasi: har holatning har qadami matni bor, havolalar
 * mavjud sahifaga, joriy sahifa holati birinchi.
 */
describe('moliya yo‘riqnomasi', () => {
  const g = (uzLatn as unknown as { moneyGuide: { scenarios: Record<string, Record<string, string>> } })
    .moneyGuide.scenarios;

  it('har holat va har qadamning matni bor', () => {
    for (const s of MONEY_GUIDE) {
      expect(g[s.id]?.title, s.id).toBeTruthy();
      for (const step of s.steps) expect(g[s.id]?.[step.key], `${s.id}.${step.key}`).toBeTruthy();
    }
  });

  it('kassir «To‘lov qabul qilish»da — haydovchi pulini qabul qilish birinchi', () => {
    expect(guideFor('cashier', '/cash-handover')[0].id).toBe('receiveFromStaff');
    expect(guideFor('cashier', '/finance/cash-close')[0].id).toBe('closeDay');
  });

  it('haydovchiga faqat o‘z holati; rahbar holatlari kassirga ko‘rinmaydi', () => {
    expect(guideFor('driver', '/my-cash').map((s) => s.id)).toEqual(['driverHandover']);
    expect(guideFor('cashier', '/').some((s) => s.id === 'ownerTake')).toBe(false);
  });
});
