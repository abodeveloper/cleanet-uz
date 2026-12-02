import {
  checkPromotionEligible,
  normalizePromoCode,
  promoCodeInText,
} from './promotion-rules';

const now = new Date('2026-12-02T10:00:00Z');
const promo = (over = {}) => ({
  isActive: true,
  startsAt: null as Date | null,
  endsAt: null as Date | null,
  totalLimit: null as number | null,
  perCustomerLimit: 1 as number | null,
  newCustomersOnly: false,
  ...over,
});
const fresh = { total: 0, byCustomer: 0, customerHasOtherOrders: false };

describe('aksiya qoidalari', () => {
  it("kod katta-kichik harf va bo'shliqsiz", () => {
    expect(normalizePromoCode('  bahor20 ')).toBe('BAHOR20');
  });

  it('hamma shart bajarilsa — ruxsat', () => {
    expect(checkPromotionEligible(promo(), fresh, now)).toBeNull();
  });

  it.each([
    ['inactive', promo({ isActive: false }), fresh],
    ['not_started', promo({ startsAt: new Date('2026-12-03') }), fresh],
    ['expired', promo({ endsAt: new Date('2026-12-02T10:00:00Z') }), fresh],
    ['limit_reached', promo({ totalLimit: 5 }), { ...fresh, total: 5 }],
    ['customer_limit', promo(), { ...fresh, byCustomer: 1 }],
    [
      'not_new_customer',
      promo({ newCustomersOnly: true }),
      { ...fresh, customerHasOtherOrders: true },
    ],
  ])('%s', (reason, p, usage) => {
    expect(checkPromotionEligible(p, usage, now)).toBe(reason);
  });

  it("limitlar bo'sh = cheksiz", () => {
    expect(
      checkPromotionEligible(
        promo({ totalLimit: null, perCustomerLimit: null }),
        { total: 999, byCustomer: 50, customerHasOtherOrders: true },
        now,
      ),
    ).toBeNull();
  });
});

describe('promoCodeInText', () => {
  it('kodni so‘z sifatida topadi (katta-kichik farqsiz, tinish belgisi bilan)', () => {
    expect(
      promoCodeInText('EcoWash: bahor20 kodi bilan 20% chegirma!', ['BAHOR20']),
    ).toBe('BAHOR20');
    expect(promoCodeInText('Kod: «BAHOR20».', ['BAHOR20'])).toBe('BAHOR20');
  });
  it('boshqa so‘z ichidagi kodni olmaydi', () => {
    expect(promoCodeInText('BAHOR2026 aksiyasi', ['BAHOR20'])).toBeNull();
    expect(promoCodeInText('Chegirma bor', [])).toBeNull();
  });
  it('bir nechta bo‘lsa — matnda birinchisi', () => {
    expect(promoCodeInText('YOZ10 yoki BAHOR20', ['BAHOR20', 'YOZ10'])).toBe(
      'YOZ10',
    );
  });
});
