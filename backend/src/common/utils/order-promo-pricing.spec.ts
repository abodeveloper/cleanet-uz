import { OrderDiscountType } from '../enums';
import {
  applyOrderDiscountFromOrder,
  computeOrderTotals,
  computePromoDeduction,
  orderPayBase,
  type OrderPromoRule,
} from './order-pricing.util';

const rule = (over: Partial<OrderPromoRule> = {}): OrderPromoRule => ({
  rewardType: 'percent',
  rewardValue: 20,
  maxDiscount: null,
  minOrderAmount: null,
  fixedAmount: null,
  ...over,
});

const noManual = { discountType: OrderDiscountType.NONE };

describe('aksiya chegirmasi (computePromoDeduction)', () => {
  it('foiz', () => {
    expect(computePromoDeduction(200_000, rule())).toBe(40_000);
  });

  it("«ko'pi bilan» chegarasi", () => {
    expect(
      computePromoDeduction(1_000_000, rule({ maxDiscount: 100_000 })),
    ).toBe(100_000);
  });

  it('summa — buyurtmadan oshmaydi', () => {
    expect(
      computePromoDeduction(
        5_000,
        rule({ rewardType: 'amount', rewardValue: 10_000 }),
      ),
    ).toBe(5_000);
  });

  it("eng kam summa yakuniy (o'lchangan) summada tekshiriladi", () => {
    const promo = rule({ minOrderAmount: 150_000 });
    expect(computePromoDeduction(100_000, promo)).toBe(0);
    expect(computePromoDeduction(150_000, promo)).toBe(30_000);
  });

  it("o'lchanmagan buyurtma (0) — chegirma 0", () => {
    expect(computePromoDeduction(0, rule())).toBe(0);
  });

  it("bo'linganda qotirilgan ulush qoidani chetlab o'tadi", () => {
    // Shart (eng kam summa) yarmida bajarilmasa ham qotirilgan ulush qoladi.
    const promo = rule({ minOrderAmount: 500_000, fixedAmount: 12_000 });
    expect(computePromoDeduction(60_000, promo)).toBe(12_000);
    expect(computePromoDeduction(8_000, promo)).toBe(8_000);
  });
});

describe('buyurtma jami summasi (computeOrderTotals)', () => {
  it('aksiyasiz — avvalgi hisob bilan AYNAN bir xil', () => {
    const cases = [
      { order: noManual, subtotal: 123_456 },
      {
        order: {
          discountType: OrderDiscountType.PERCENT,
          discountValue: '10',
        },
        subtotal: 300_000,
      },
      {
        order: {
          discountType: OrderDiscountType.NONE,
          discountPercent: '5',
          discountValue: '7000',
        },
        subtotal: 410_000,
      },
    ];
    for (const { order, subtotal } of cases) {
      const before = applyOrderDiscountFromOrder(subtotal, order);
      expect(computeOrderTotals(subtotal, order, null)).toMatchObject({
        total: before,
        prePromoTotal: before,
        promoDeduction: 0,
      });
    }
  });

  it("qo'shilmaydi — aksiya katta bo'lsa aksiya", () => {
    const order = {
      discountType: OrderDiscountType.AMOUNT,
      discountValue: '10000',
    };
    const t = computeOrderTotals(200_000, order, rule());
    expect(t).toMatchObject({
      total: 160_000,
      prePromoTotal: 190_000,
      promoDeduction: 40_000,
    });
  });

  it("qo'shilmaydi — qo'lda chegirma katta bo'lsa qo'lda", () => {
    const order = {
      discountType: OrderDiscountType.AMOUNT,
      discountValue: '50000',
    };
    const t = computeOrderTotals(200_000, order, rule());
    expect(t).toMatchObject({
      total: 150_000,
      prePromoTotal: 150_000,
      promoDeduction: 0,
    });
  });

  it("qo'lda chegirma foiz + summa birga — jami ayirma bilan solishtiriladi", () => {
    // 5% (10 000) + 35 000 = 45 000 > aksiya 40 000 → qo'lda.
    const order = {
      discountType: OrderDiscountType.NONE,
      discountPercent: '5',
      discountValue: '35000',
    };
    expect(computeOrderTotals(200_000, order, rule()).promoDeduction).toBe(0);
  });

  it("g'olib o'lchovdan keyin almashishi mumkin", () => {
    const order = {
      discountType: OrderDiscountType.AMOUNT,
      discountValue: '30000',
    };
    // Kichik buyurtma: 20% = 20 000 < 30 000 → qo'lda.
    expect(computeOrderTotals(100_000, order, rule()).promoDeduction).toBe(0);
    // O'lchangandan keyin katta: 20% = 60 000 > 30 000 → aksiya.
    expect(computeOrderTotals(300_000, order, rule()).promoDeduction).toBe(
      60_000,
    );
  });

  it("tenglikda qo'lda chegirma qoladi", () => {
    const order = {
      discountType: OrderDiscountType.AMOUNT,
      discountValue: '40000',
    };
    expect(computeOrderTotals(200_000, order, rule()).promoDeduction).toBe(0);
  });
});

describe('xodim foizi bazasi (orderPayBase)', () => {
  it("aksiya maoshni o'zgartirmaydi", () => {
    const order = {
      discountType: OrderDiscountType.AMOUNT,
      discountValue: '10000',
    };
    const withPromo = computeOrderTotals(200_000, order, rule());
    const without = computeOrderTotals(200_000, order, null);
    expect(
      orderPayBase({
        totalAmount: withPromo.total,
        prePromoTotal: withPromo.prePromoTotal,
      }),
    ).toBe(
      orderPayBase({
        totalAmount: without.total,
        prePromoTotal: without.prePromoTotal,
      }),
    );
  });

  it("eski buyurtma (bazasi bo'sh) — jami summa", () => {
    expect(
      orderPayBase({ totalAmount: '150000.00', prePromoTotal: null }),
    ).toBe(150_000);
  });
});
