import { describe, expect, it } from 'vitest';
import { promoDiscount } from './promo-rules';

/** Kabinetdagi taxminiy chegirma — server `computePromoDeduction` bilan bir qoida. */
describe('promoDiscount', () => {
  const percent = (v: string, max: string | null = null) =>
    ({ code: 'X', rewardType: 'percent', rewardValue: v, maxDiscount: max, minOrderAmount: null }) as const;

  it('foiz — narxdan', () => {
    expect(promoDiscount(240_000, percent('20'))).toBe(48_000);
  });
  it('foiz — eng ko‘pi bilan maxDiscount', () => {
    expect(promoDiscount(240_000, percent('20', '30000'))).toBe(30_000);
  });
  it('summa — narxdan oshmaydi', () => {
    expect(promoDiscount(20_000, { code: 'X', rewardType: 'amount', rewardValue: '50000', maxDiscount: null, minOrderAmount: null })).toBe(20_000);
  });
  it('eng kam summadan kam — chegirma yo‘q, teng yoki ko‘p — bor', () => {
    const p = { ...percent('20'), minOrderAmount: '200000' };
    expect(promoDiscount(150_000, p)).toBe(0);
    expect(promoDiscount(200_000, p)).toBe(40_000);
  });
  it('narx noma‘lum — chegirma yo‘q', () => {
    expect(promoDiscount(0, percent('20'))).toBe(0);
  });
});
