import { computeOrderDiscountBreakdown } from './order-discount';
import { discountBaseOf } from '@/modules/services/utils/addon-pricing';
import { describe, expect, it } from 'vitest';
import {
  computeItemLineTotal,
  isOrderPricingIncomplete,
  isPricePending,
  orderItemsForPricingCheck,
  resolveAdvanceRemaining,
  resolveEffectiveUnitPrice,
  itemAddonShift,
  itemPaidWorks,
  priceBreakdownText,
} from './order-pricing';

describe('isOrderPricingIncomplete', () => {
  it('bitta o‘lchanmagan m² buyum bo‘lsa — yakuniy summa aniq emas', () => {
    expect(
      isOrderPricingIncomplete([
        {
          area: '2',
          unitType: 'sq_meter',
          servicePricePerUnit: '15000',
        },
        {
          area: null,
          unitType: 'sq_meter',
          servicePricePerUnit: '15000',
        },
      ]),
    ).toBe(true);
  });

  it('hamma tirik buyum o‘lchangan bo‘lsa — aniq', () => {
    expect(
      isOrderPricingIncomplete([
        {
          area: '2',
          unitType: 'sq_meter',
          servicePricePerUnit: '15000',
        },
        {
          quantity: 1,
          unitType: 'piece',
          servicePricePerUnit: '5000',
        },
      ]),
    ).toBe(false);
  });

  it('bo‘sh ro‘yxat — aniq (ko‘rsatadigan summa yo‘q)', () => {
    expect(isOrderPricingIncomplete([])).toBe(false);
  });
});

describe('resolveAdvanceRemaining', () => {
  it('o‘lchash tugamaguncha qoldiq emas — 0 (erkin summa)', () => {
    const items = orderItemsForPricingCheck([
      {
        area: '2',
        unitType: 'sq_meter',
        servicePricePerUnit: '15000',
        itemStatus: 'pending',
      },
      {
        area: null,
        unitType: 'sq_meter',
        servicePricePerUnit: '15000',
        itemStatus: 'pending',
      },
    ]);
    expect(resolveAdvanceRemaining('30000', '0', items)).toBe(0);
  });

  it('jami aniq bo‘lsa — to‘langanidan keyingi qoldiq', () => {
    const items = orderItemsForPricingCheck([
      {
        area: '2',
        unitType: 'sq_meter',
        servicePricePerUnit: '15000',
        itemStatus: 'pending',
      },
    ]);
    expect(resolveAdvanceRemaining('30000', '5000', items)).toBe(25000);
  });
});

describe('isPricePending', () => {
  it('m² da area yo‘q — kutilmoqda', () => {
    expect(
      isPricePending(
        { area: null },
        { unitType: 'sq_meter', pricePerUnit: '15000' },
      ),
    ).toBe(true);
  });
});

describe('o‘z ishi bor buyum (2026-12-10)', () => {
  const overrides = [{ serviceId: 's', unitPrice: '20000' }];
  it('kelishilgan narxga buyumning tuzatishi qo‘shiladi', () => {
    expect(resolveEffectiveUnitPrice({ serviceId: 's', addonShift: -5000 }, undefined, overrides)).toBe(15000);
  });
  it('ishsiz (eski) buyumda kelishilgan narx o‘zi', () => {
    expect(resolveEffectiveUnitPrice({ serviceId: 's', unitPrice: '15000' }, undefined, overrides)).toBe(20000);
  });
  it('tuzatish: buyumning ishi minus kelishuvdagi', () => {
    const agreed = [{ serviceId: 's', price: '2000' }, { serviceId: 's', price: '3000' }];
    expect(itemAddonShift({ serviceId: 's', addons: [{ price: '2000' }] }, agreed)).toBe(-3000);
    expect(itemAddonShift({ serviceId: 's', addons: null }, agreed)).toBeNull();
  });
});

describe('narx tarkibi (2026-12-10)', () => {
  const t = (key: string, o?: Record<string, string | number>) =>
    key.endsWith('Agreed') ? `${o?.price} yuvish (kelishilgan)` : `${o?.price} yuvish`;
  it('yuvish + har ish', () => {
    expect(
      priceBreakdownText(17000, [{ name: 'Yig‘ib olish', price: 1000 }, { name: 'Solib berish', price: 1000 }], false, t),
    ).toBe('15 000 yuvish + 1 000 yig‘ib olish + 1 000 solib berish');
  });
  it('kelishilgan narx belgilanadi; o‘z ishi bo‘sh bo‘lsa — kelishuv ishi emas', () => {
    expect(priceBreakdownText(13000, [{ name: 'Ilish', price: 1000 }], true, t)).toBe(
      '12 000 yuvish (kelishilgan) + 1 000 ilish',
    );
    expect(itemPaidWorks({ serviceId: 's', addons: [] }, [{ serviceId: 's', name: 'Ilish', price: '1000' }])).toEqual([]);
  });
});

describe('qo‘shimcha ishlar hisobi (2026-12-11)', () => {
  const kg = { unitType: 'kg', pricePerUnit: '15000' };
  const works = [
    { name: 'Dazmol', price: 3000 },
    { name: 'Ilish', price: 10000, per: 'piece' as const },
  ];
  it('donasiga ish qator summasiga bir marta', () => {
    const item = { serviceId: 'p', unitPrice: '18000', works };
    expect(computeItemLineTotal({ ...item, area: '2' }, kg)).toBe(46000);
    expect(computeItemLineTotal({ ...item, area: '4' }, kg)).toBe(82000);
    expect(computeItemLineTotal({ ...item, area: null }, kg)).toBeNull();
  });
  it('tarkibda yuvishdan faqat birlikka narxlangani ayriladi', () => {
    const t = (key: string, o?: Record<string, string | number>) =>
      key.endsWith('Piece') ? `${o?.price} ${o?.name} (donasiga)` : `${o?.price} yuvish`;
    expect(priceBreakdownText(18000, works, false, t)).toBe(
      '15 000 yuvish + 3 000 dazmol + 10 000 ilish (donasiga)',
    );
  });
  it('foizli chegirma bazasi server bilan bir xil', () => {
    const separate = { mode: 'separate' as const, discount: false, staffPercent: false };
    expect(discountBaseOf(204000, '24000.00', separate)).toBe(180000);
    expect(discountBaseOf(204000, '24000.00', { ...separate, discount: true })).toBe(204000);
    expect(discountBaseOf(204000, '24000.00', null)).toBe(204000);
    expect(computeOrderDiscountBreakdown(204000, 10, 0, 180000).total).toBe(186000);
  });
});
