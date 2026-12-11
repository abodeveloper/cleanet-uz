import { OrderFulfillmentMode, ServiceUnitType } from '../enums';
import {
  discountBaseOf,
  freezeAddonPricing,
  normalizeAddonPricing,
  type AddonPricing,
} from './addon-pricing.util';
import {
  computeItemLineTotal,
  computeOrderTotals,
  itemPriceParts,
  mergeWorkLines,
  orderMinCheckAmount,
  type OrderPromoRule,
} from './order-pricing.util';
import {
  freezeOrderAddons,
  sanitizeServiceAddons,
  type OrderServiceAddon,
} from './service-addons.util';

const CARPET = {
  id: 'carpet',
  pricePerUnit: '15000',
  unitType: ServiceUnitType.SQ_METER,
};
const CURTAIN = {
  id: 'curtain',
  pricePerUnit: '15000',
  unitType: ServiceUnitType.KG,
};
const work = (
  serviceId: string,
  name: string,
  price: number,
  per?: 'piece',
): OrderServiceAddon => ({
  serviceId,
  addonId: name,
  name,
  price: price.toFixed(2),
  leg: 'pickup',
  ...(per ? { per } : {}),
});
const separate = (over: Partial<AddonPricing> = {}): AddonPricing => ({
  mode: 'separate',
  discount: false,
  staffPercent: false,
  ...over,
});
const order = (serviceAddons: OrderServiceAddon[]) => ({
  fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
  serviceAddons,
});
// 12 m² gilam: 15 000 yuvish + yig'ib olish 1 000 + solib berish 1 000.
const BOTH = [
  work('carpet', 'Yig‘ib olish', 1000),
  work('carpet', 'Solib berish', 1000),
];
const carpetItem = { unitPrice: '17000.00', area: '12.00' };
const totalsOf = (
  pricing: AddonPricing | null,
  discount: { discountPercent?: string; discountValue?: string },
  promo: OrderPromoRule | null = null,
) => {
  const p = itemPriceParts(
    carpetItem,
    CARPET,
    null,
    'carpet',
    order(BOTH),
    pricing,
  );
  return computeOrderTotals(p.lineTotal, discount, promo, {
    works: p.lineTotal - p.washTotal,
    pricing,
  });
};
const percentPromo = (over: Partial<OrderPromoRule> = {}): OrderPromoRule => ({
  rewardType: 'percent',
  rewardValue: 10,
  maxDiscount: null,
  minOrderAmount: null,
  fixedAmount: null,
  ...over,
});

describe('qo‘shimcha ishlar hisobi', () => {
  it('mockupdagi buyurtma: ichida 183 600, alohida 186 000', () => {
    const ten = { discountPercent: '10' };
    expect(totalsOf(null, ten)).toMatchObject({
      total: 183_600,
      payBase: 183_600,
    });
    expect(totalsOf(separate(), ten)).toMatchObject({
      total: 186_000,
      payBase: 162_000,
    });
  });

  it('ikki tugma bir-biridan mustaqil', () => {
    const ten = { discountPercent: '10' };
    expect(totalsOf(separate({ discount: true }), ten)).toMatchObject({
      total: 183_600,
      payBase: 162_000,
    });
    expect(totalsOf(separate({ staffPercent: true }), ten)).toMatchObject({
      total: 186_000,
      payBase: 186_000,
    });
  });

  it('so‘mdagi chegirma ikkala yo‘lda ham umumiy summadan', () => {
    const fixed = { discountValue: '50000' };
    expect(totalsOf(null, fixed).total).toBe(154_000);
    expect(totalsOf(separate(), fixed).total).toBe(154_000);
  });

  it('foizli aksiya yuvishdan, «eng kam summa» esa butun summadan', () => {
    const promo = percentPromo({ minOrderAmount: 200_000 });
    expect(totalsOf(separate(), {}, promo)).toMatchObject({
      total: 186_000,
      promoDeduction: 18_000,
    });
    expect(
      totalsOf(
        separate(),
        {},
        percentPromo({ rewardType: 'amount', rewardValue: 30_000 }),
      ).promoDeduction,
    ).toBe(30_000);
  });

  it('alohida: yuvish va ishlar yig‘indisi qator summasiga teng', () => {
    const p = itemPriceParts(
      carpetItem,
      CARPET,
      null,
      'carpet',
      order(BOTH),
      separate(),
    );
    expect(p.washPrice).toBe(15_000);
    expect(p.washTotal).toBe(180_000);
    expect(p.works.map((w) => w.total)).toEqual([12_000, 12_000]);
    expect(p.washTotal + 24_000).toBe(p.lineTotal);
    // «Ichida» da ajralmaydi — mijoz bitta narx ko'radi.
    const inside = itemPriceParts(
      carpetItem,
      CARPET,
      null,
      'carpet',
      order(BOTH),
      null,
    );
    expect(inside).toMatchObject({
      washPrice: 17_000,
      washTotal: 204_000,
      works: [],
    });
  });

  it('kelishilgan narx yuvish haqida: ish uning ustida qoladi', () => {
    const p = itemPriceParts(
      carpetItem,
      CARPET,
      [{ serviceId: 'carpet', unitPrice: '13000.00' }], // 11 000 + 2 000 ish
      'carpet',
      order(BOTH),
      separate(),
    );
    expect(p).toMatchObject({ washPrice: 11_000, washTotal: 132_000 });
  });

  it('donasiga narx o‘lchovga ko‘paymaydi', () => {
    const addons = [
      work('curtain', 'Ilish', 10_000, 'piece'),
      work('curtain', 'Dazmol', 3000),
    ];
    const total = (area: string) =>
      computeItemLineTotal(
        { unitPrice: '18000.00', area, addons },
        CURTAIN,
        null,
        'curtain',
        order([]),
      );
    expect(total('2')).toBe(46_000);
    expect(total('4')).toBe(82_000);
    const p = itemPriceParts(
      { unitPrice: '18000.00', area: '2', addons },
      CURTAIN,
      null,
      'curtain',
      order([]),
      separate(),
    );
    expect(p.washTotal).toBe(30_000);
    expect(p.works).toEqual([
      { name: 'Ilish', per: 'piece', measure: 1, price: 10_000, total: 10_000 },
      { name: 'Dazmol', per: 'unit', measure: 2, price: 3000, total: 6000 },
    ]);
  });

  it('o‘lchanmagan buyumda donasiga ish ham hali sanalmaydi', () => {
    const addons = [work('curtain', 'Ilish', 10_000, 'piece')];
    const p = itemPriceParts(
      { unitPrice: '15000.00', area: null, addons },
      CURTAIN,
      null,
      'curtain',
      order([]),
      separate(),
    );
    expect(p).toEqual({
      lineTotal: 0,
      washPrice: 15_000,
      washTotal: 0,
      works: [],
    });
  });

  it('qo‘lda yozilgan past narxda yuvish manfiy chiqmaydi', () => {
    const p = itemPriceParts(
      { unitPrice: '1500.00', area: '12' },
      CARPET,
      null,
      'carpet',
      order(BOTH),
      separate(),
    );
    expect(p).toMatchObject({ washTotal: 18_000, works: [] });
  });

  it('bir xil ish bitta qatorda, boshqa narxdagisi — o‘zida', () => {
    const line = (price: number, measure: number) => ({
      unitType: ServiceUnitType.SQ_METER,
      works: [
        {
          name: 'Yig‘ib olish',
          per: 'unit' as const,
          measure,
          price,
          total: measure * price,
        },
      ],
    });
    expect(
      mergeWorkLines([line(1000, 12), line(1000, 6), line(2000, 5)]),
    ).toEqual([
      {
        name: 'Yig‘ib olish',
        unitType: 'sq_meter',
        measure: 18,
        price: 1000,
        total: 18_000,
      },
      {
        name: 'Yig‘ib olish',
        unitType: 'sq_meter',
        measure: 5,
        price: 2000,
        total: 10_000,
      },
    ]);
  });

  it('operatorning eng kam summasi butun buyurtmaga qaraydi', () => {
    const o = {
      totalAmount: '204000',
      prePromoTotal: '180000',
      addonsAmount: '24000',
    };
    expect(orderMinCheckAmount({ ...o, addonPricing: separate() })).toBe(
      204_000,
    );
    expect(orderMinCheckAmount({ ...o, addonPricing: null })).toBe(180_000);
  });

  it('sozlama: noma’lum qiymat «ichida», buyurtmaga faqat «alohida» muzlaydi', () => {
    expect(normalizeAddonPricing({ mode: 'boshqa', discount: 1 })).toEqual({
      mode: 'included',
      discount: false,
      staffPercent: false,
    });
    expect(freezeAddonPricing(null)).toBeNull();
    expect(freezeAddonPricing({ mode: 'included', discount: true })).toBeNull();
    expect(freezeAddonPricing({ mode: 'separate', discount: true })).toEqual(
      separate({ discount: true }),
    );
    expect(discountBaseOf(100, 30, null)).toBe(100);
  });

  it('donasiga belgisi katalogdan buyurtmaga o‘tadi; doim ishda bo‘lmaydi', () => {
    const [hang, always] = sanitizeServiceAddons([
      { name: 'Ilish', price: 10_000, leg: 'delivery', per: 'piece' },
      {
        name: 'Dazmol',
        price: 5,
        leg: 'after_wash',
        always: true,
        per: 'piece',
      },
    ]);
    expect(hang.per).toBe('piece');
    expect(always).not.toHaveProperty('per');
    const { addons } = freezeOrderAddons(
      [{ serviceId: 's', addonId: hang.id }],
      [{ id: 's', addons: [hang] }],
    );
    expect(addons?.[0]).toMatchObject({ per: 'piece', price: '10000.00' });
  });
});
