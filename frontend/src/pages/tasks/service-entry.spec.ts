import { describe, expect, it } from 'vitest';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import {
  agreedLineAddons,
  itemLineAddons,
  itemWorksForLeg,
  lineAddonGroups,
  lineEstimate,
  resizeLineAddons,
} from './service-entry';

const gilam: OrderFormService = {
  id: 'g',
  name: 'Gilam yuvish (Oddiy)',
  unitType: 'sq_meter',
  pricePerUnit: '15000',
  addons: [
    { id: 'yigib', name: 'Yig‘ib olish', price: 1000, leg: 'pickup' },
    { id: 'solib', name: 'Solib berish', price: 1000, leg: 'delivery' },
    { id: 'dazmol', name: 'Dazmol', price: 0, leg: 'after_wash', always: true },
  ],
};
const agreed = [
  { serviceId: 'g', addonId: 'solib', name: 'Solib berish', price: '1000', leg: 'delivery' as const },
];

describe('service entry', () => {
  it('a new line pre-selects the operator agreement for all items', () => {
    expect(agreedLineAddons(gilam, 2, agreed)).toEqual([
      { addonId: 'yigib', count: 0 },
      { addonId: 'solib', count: 2 },
    ]);
  });

  it('a saved item reads its own list, or the agreement when it has none', () => {
    expect(itemLineAddons({ serviceId: 'g', addons: [] }, gilam, agreed)).toEqual([
      { addonId: 'yigib', count: 0 },
      { addonId: 'solib', count: 0 },
    ]);
    expect(itemLineAddons({ serviceId: 'g', addons: null }, gilam, agreed)[1]).toEqual({
      addonId: 'solib',
      count: 1,
    });
  });

  it('resizing keeps «all» as all and caps the rest', () => {
    expect(
      resizeLineAddons(
        [
          { addonId: 'yigib', count: 2 },
          { addonId: 'solib', count: 1 },
        ],
        2,
        4,
      ),
    ).toEqual([
      { addonId: 'yigib', count: 4 },
      { addonId: 'solib', count: 1 },
    ]);
  });

  it('groups names for the list row', () => {
    const groups = lineAddonGroups(
      {
        quantity: '2',
        addons: [
          { addonId: 'yigib', count: 1 },
          { addonId: 'solib', count: 2 },
        ],
      },
      gilam,
      null,
    );
    expect(groups).toEqual({
      all: ['Dazmol', 'Solib berish'],
      partial: [{ count: 1, names: ['Yig‘ib olish'] }],
    });
  });

  it('home works per item — the delivery driver knows which carpet', () => {
    const items = [
      { shortId: '2-1', serviceId: 'g', addons: [agreed[0]!] },
      { shortId: '2-2', serviceId: 'g', addons: [] },
      { shortId: '2-3', serviceId: 'g', addons: null },
    ];
    expect(itemWorksForLeg(items, [gilam], agreed, 'delivery')).toEqual([
      { name: 'Solib berish', shortIds: ['2-1', '2-3'] },
    ]);
  });
});

describe('lineEstimate', () => {
  it('m² × narx, ish faqat aytilgan buyumga', () => {
    const line = { quantity: '2', width: '3', length: '4', addons: [{ addonId: 'yigib', count: 1 }, { addonId: 'solib', count: 0 }] };
    // 12 m² × 15 000 × 2 + 12 m² × 1 000
    expect(lineEstimate(line, gilam, null)).toEqual({ amount: 372000 });
  });
  it('o‘lchamsiz m² va kg — summa aytilmaydi', () => {
    expect(lineEstimate({ quantity: '1', width: '', length: '' }, gilam, null)).toEqual({ measure: 'sq_meter' });
  });
  it('kelishilgan narxdan kelishuv ishi chiqib, buyumniki qo‘shiladi', () => {
    const line = { quantity: '1', width: '1', length: '1', addons: [{ addonId: 'yigib', count: 0 }, { addonId: 'solib', count: 0 }] };
    // kelishuv 13 000 = 12 000 yuvish + 1 000 solib berish; bu buyumda ish yo'q
    expect(lineEstimate(line, gilam, agreed, [{ serviceId: 'g', unitPrice: '13000' }])).toEqual({ amount: 12000 });
  });
});
