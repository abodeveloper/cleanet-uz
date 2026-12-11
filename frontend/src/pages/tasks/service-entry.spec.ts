import { describe, expect, it } from 'vitest';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import {
  agreedLineAddons,
  itemLineAddons,
  itemWorksForLeg,
  lineAddonGroups,
  lineEstimate,
  linesFromUnits,
  unitsFromLine,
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
    const line = { quantity: '2', width: '3', length: '4', weight: '', addons: [{ addonId: 'yigib', count: 1 }, { addonId: 'solib', count: 0 }] };
    // 12 m² × 15 000 × 2 + 12 m² × 1 000
    expect(lineEstimate(line, gilam, null)).toEqual({ amount: 372000 });
  });
  it('o‘lchamsiz m² va kg — summa emas, ishlari bilan birlik narxi', () => {
    const line = { quantity: '1', width: '', length: '', weight: '' };
    expect(lineEstimate(line, gilam, null)).toEqual({ measure: 'sq_meter', unitPrice: 15000 });
    const parda: OrderFormService = { ...gilam, unitType: 'kg' };
    const works = [{ addonId: 'yigib', count: 1 }, { addonId: 'solib', count: 1 }];
    expect(lineEstimate({ ...line, addons: works }, parda, null)).toEqual({ measure: 'kg', unitPrice: 17000 });
    // Haydovchi tortgan bo'lsa — summa.
    expect(lineEstimate({ ...line, weight: '3.5', addons: works }, parda, null)).toEqual({ amount: 59500 });
    // 2 tadan bittasida ish bor — bitta narx aytib bo'lmaydi.
    expect(lineEstimate({ ...line, quantity: '2', addons: works }, parda, null)).toEqual({ measure: 'kg', unitPrice: null });
  });
  it('kelishilgan narxdan kelishuv ishi chiqib, buyumniki qo‘shiladi', () => {
    const line = { quantity: '1', width: '1', length: '1', weight: '', addons: [{ addonId: 'yigib', count: 0 }, { addonId: 'solib', count: 0 }] };
    // kelishuv 13 000 = 12 000 yuvish + 1 000 solib berish; bu buyumda ish yo'q
    expect(lineEstimate(line, gilam, agreed, [{ serviceId: 'g', unitPrice: '13000' }])).toEqual({ amount: 12000 });
  });
});

describe('each item separately (2026-12-10)', () => {
  it('a line splits into items: work on the first `count` ones', () => {
    const units = unitsFromLine({ quantity: '2', width: '3', length: '4', weight: '', addons: [{ addonId: 'yigib', count: 1 }] });
    expect(units).toEqual([
      { width: '3', length: '4', weight: '', works: ['yigib'] },
      { width: '3', length: '4', weight: '', works: [] },
    ]);
  });

  it('different sizes stay separate lines, identical ones merge', () => {
    const lines = linesFromUnits(
      [
        { width: '3', length: '4', weight: '', works: ['yigib', 'solib'] },
        { width: '2', length: '3', weight: '', works: ['solib'] },
        { width: '2', length: '3', weight: '', works: ['solib'] },
      ],
      gilam,
      null,
    );
    expect(lines.map((l) => [l.quantity, l.width, l.length, l.addons])).toEqual([
      ['1', '3', '4', [{ addonId: 'yigib', count: 1 }, { addonId: 'solib', count: 1 }]],
      ['2', '2', '3', [{ addonId: 'yigib', count: 0 }, { addonId: 'solib', count: 2 }]],
    ]);
  });

  it('an untouched item takes the agreement; a saved item keeps its own line', () => {
    const initial = { id: 'x', itemId: 'it-1', serviceId: 'g', quantity: '1', width: '', length: '', weight: '', unitPrice: '' };
    const lines = linesFromUnits([{ width: '', length: '', weight: '' }, { width: '', length: '', weight: '' }], gilam, agreed, initial);
    expect(lines.map((l) => [l.id, l.itemId, l.quantity])).toEqual([
      ['x', 'it-1', '1'],
      [lines[1]!.id, undefined, '1'],
    ]);
    expect(lines[1]!.addons).toEqual([
      { addonId: 'yigib', count: 0 },
      { addonId: 'solib', count: 1 },
    ]);
  });

  it('kg items keep their own weight, a carpet never gets one', () => {
    const units = [
      { width: '', length: '', weight: '2' },
      { width: '', length: '', weight: '3.5' },
    ];
    const parda: OrderFormService = { ...gilam, unitType: 'kg' };
    expect(linesFromUnits(units, parda, null).map((l) => l.weight)).toEqual(['2', '3.5']);
    expect(linesFromUnits(units, gilam, null).map((l) => [l.quantity, l.weight])).toEqual([['2', '']]);
  });
});
