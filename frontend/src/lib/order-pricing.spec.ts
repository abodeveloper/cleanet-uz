import { describe, expect, it } from 'vitest';
import {
  isOrderPricingIncomplete,
  isPricePending,
  orderItemsForPricingCheck,
  resolveAdvanceRemaining,
  resolveEffectiveUnitPrice,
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
  it('kelishilgan xizmat narxi o‘rniga buyumning narxi', () => {
    expect(resolveEffectiveUnitPrice({ serviceId: 's', unitPrice: '15000', addons: [] }, undefined, overrides)).toBe(15000);
  });
  it('ishsiz (eski) buyumda kelishilgan narx ustun', () => {
    expect(resolveEffectiveUnitPrice({ serviceId: 's', unitPrice: '15000' }, undefined, overrides)).toBe(20000);
  });
});
