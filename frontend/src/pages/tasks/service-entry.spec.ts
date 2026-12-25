import { describe, expect, it } from 'vitest';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import {
  agreedWorkIds,
  agreementGap,
  agreementOf,
  entryCost,
  itemLineAddons,
  itemWorkNames,
  itemWorksForLeg,
  linesFromUnits,
  pickPrice,
  unitsFromLine,
  withoutHomeWorks,
} from './service-entry';
import { groupServiceTiles } from './service-tiles';
import { workshopStatusFlow } from '@/lib/order-status-flow';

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

  it('usual work is pre-ticked only when nobody has asked the customer yet', () => {
    const parda = { ...gilam, addons: [{ id: 'iron', name: 'Dazmol', price: 5000, leg: 'after_wash' as const, usual: true }] };
    const asked = { serviceAddons: agreed, addonsAgreed: true };
    expect(agreedWorkIds(parda, agreementOf({ serviceAddons: [], addonsAgreed: false }))).toEqual(['iron']);
    // The operator unticked it — the driver must not see it ticked again.
    expect(agreedWorkIds(parda, agreementOf({ serviceAddons: [], addonsAgreed: true }))).toEqual([]);
    expect(agreedWorkIds(parda, agreementOf(asked))).toEqual([]);
  });

  it('card names: always-included work first, then the item’s own', () => {
    expect(itemWorkNames({ serviceId: 'g', addons: [agreed[0]!] }, gilam, null)).toEqual(['Dazmol', 'Solib berish']);
    expect(itemWorkNames({ serviceId: 'g', addons: [] }, gilam, agreed)).toEqual(['Dazmol']);
    expect(itemWorkNames({ serviceId: 'g', addons: null }, gilam, agreed)).toEqual(['Dazmol', 'Solib berish']);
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

describe('entryCost', () => {
  const unit = (over: object) => ({ width: '', length: '', weight: '', works: [] as string[], ...over });
  const parda: OrderFormService = { ...gilam, unitType: 'kg' };

  it('m² × narx, ish faqat belgilangan buyumga', () => {
    const cost = entryCost(
      [unit({ width: '3', length: '4', works: ['yigib'] }), unit({ width: '3', length: '4' })],
      gilam,
      null,
    );
    expect(cost.rows).toEqual([
      { work: null, measure: 24, price: 15000, amount: 360000 },
      { work: 'Yig‘ib olish', measure: 12, price: 1000, amount: 12000 },
    ]);
    expect(cost).toMatchObject({ total: 372000, pending: 0, unitPrice: null });
  });

  it('o‘lchamsiz m² va kg — summa emas, ishlari bilan birlik narxi', () => {
    expect(entryCost([unit({})], gilam, null)).toEqual({
      rows: [],
      total: 0,
      pending: 1,
      unitPrice: 15000,
      piecePrice: 0,
    });
    const works = ['yigib', 'solib'];
    expect(entryCost([unit({ works })], parda, null)).toMatchObject({ pending: 1, unitPrice: 17000 });
    // Haydovchi bittasini tortgan — o'shaniki hisobda, ikkinchisi kutadi.
    expect(entryCost([unit({ works, weight: '3.5' }), unit({ works })], parda, null)).toMatchObject({
      total: 59500,
      pending: 1,
      unitPrice: 17000,
    });
  });

  it('donasiga ish o‘lchovga ko‘paymaydi, o‘lchanmaganda yonida aytiladi', () => {
    const curtain: OrderFormService = {
      ...parda,
      addons: [{ id: 'ilish', name: 'Ilish', price: 10000, leg: 'delivery', per: 'piece' }],
    };
    const works = ['ilish'];
    const cost = entryCost([unit({ works, weight: '2' }), unit({ works, weight: '4' })], curtain, null);
    expect(cost.rows[1]).toEqual({ work: 'Ilish', measure: 2, price: 10000, amount: 20000, per: 'piece' });
    expect(cost.total).toBe(110000);
    expect(entryCost([unit({ works })], curtain, null)).toMatchObject({ unitPrice: 15000, piecePrice: 10000 });
  });

  it('kelishilgan narxdan kelishuv ishi chiqib, buyumniki qo‘shiladi', () => {
    // kelishuv 13 000 = 12 000 yuvish + 1 000 solib berish; bu buyumda ish yo'q
    const one = unit({ width: '1', length: '1' });
    expect(entryCost([one], gilam, agreed, [{ serviceId: 'g', unitPrice: '13000' }]).total).toBe(12000);
    // Tegilmagan buyum — kelishuv ishi bilan.
    expect(entryCost([{ ...one, works: undefined }], gilam, agreed, [{ serviceId: 'g', unitPrice: '13000' }]).total).toBe(13000);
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

describe('pickPrice (2026-12-12)', () => {
  const adyol = (id: string, size: string, type: string, price: string): OrderFormService => ({
    id,
    name: `Adyol yuvish (${size}, ${type})`,
    unitType: 'piece',
    pricePerUnit: price,
    itemKind: null,
    itemName: 'Adyol',
    variantName: `${size}, ${type}`,
    sizeName: size,
    typeName: type,
  });
  const [tile] = groupServiceTiles([
    adyol('a', '2 kishilik', 'Qalin', '90000'),
    adyol('b', '2 kishilik', 'Yupqa', '70000'),
    adyol('c', '1 kishilik', 'Qalin', '70000'),
  ]);

  it('shows the price this button would give, the other choice kept', () => {
    const pick = { size: '2 kishilik', type: 'Qalin' };
    expect(pickPrice(tile!, pick, 'type', 'Yupqa', null)).toBe(70000);
    expect(pickPrice(tile!, pick, 'size', '1 kishilik', null)).toBe(70000);
  });

  it('nothing while the other choice is empty or the pair does not exist', () => {
    expect(pickPrice(tile!, { size: '', type: '' }, 'type', 'Qalin', null)).toBeNull();
    expect(pickPrice(tile!, { size: '', type: 'Yupqa' }, 'size', '1 kishilik', null)).toBeNull();
  });

  it('uses the price agreed with the customer', () => {
    const pick = { size: '2 kishilik', type: '' };
    expect(pickPrice(tile!, pick, 'type', 'Qalin', null, [{ serviceId: 'a', unitPrice: '80000' }])).toBe(80000);
  });

  it('one question only (carpet types): every button has its price at once', () => {
    const [g] = groupServiceTiles([gilam, { ...gilam, id: 'i', name: 'Gilam yuvish (Ipak)', pricePerUnit: '40000' }].map(
      (s) => ({ ...s, itemName: 'Gilam', variantName: s.id === 'i' ? 'Ipak' : 'Oddiy', typeName: s.id === 'i' ? 'Ipak' : 'Oddiy', sizeName: null }),
    ));
    expect(pickPrice(g!, { size: '', type: '' }, 'type', 'Ipak', null)).toBe(40000);
  });
});

describe('mijoz o‘zi olib keladi / olib ketadi', () => {
  const ids = (order: Parameters<typeof withoutHomeWorks>[1]) =>
    withoutHomeWorks([gilam], order)[0]!.addons!.map((a) => a.id);

  it('uydagi ish taklif qilinmaydi, kelishilgani qoladi', () => {
    expect(ids({ pickupMode: 'driver', deliveryMode: 'driver' })).toEqual(['yigib', 'solib', 'dazmol']);
    expect(ids({ pickupMode: 'customer', deliveryMode: 'driver' })).toEqual(['solib', 'dazmol']);
    expect(ids({ pickupMode: 'customer', deliveryMode: 'customer' })).toEqual(['dazmol']);
    expect(ids({ pickupMode: 'customer', deliveryMode: 'customer', serviceAddons: agreed })).toEqual([
      'solib',
      'dazmol',
    ]);
  });

  it('buyurtma qadamlarida bo‘lmaydigan yo‘l chizilmaydi, joriy holat qoladi', () => {
    const flow = (current: string) =>
      workshopStatusFlow({ pickupMode: 'customer', deliveryMode: 'customer', current });
    expect(flow('washing')).toEqual(['pending', 'queued', 'washing', 'washed', 'packaging', 'packaged', 'completed']);
    expect(flow('out_for_delivery')).toContain('out_for_delivery');
    expect(workshopStatusFlow({ current: 'washing' })).toHaveLength(10);
  });
});

describe('kelishuv boshqa turga yozilgan (2026-12-25)', () => {
  const of = (id: string, itemName = 'Gilam', over: Partial<OrderFormService> = {}): OrderFormService => ({
    ...gilam,
    id,
    itemName,
    addons: gilam.addons!.map((a) => ({ ...a, id: `${id}-${a.id}` })),
    ...over,
  });
  const oddiy = { ...gilam, itemName: 'Gilam' };
  const jun = of('jun');
  const all = [oddiy, jun, of('parda', 'Parda')];
  const price = [{ serviceId: 'g', unitPrice: '12000' }];

  it('boshqa turdagi gilamda ish va narx aytiladi, o‘zi belgilanmaydi', () => {
    const gap = agreementGap(jun, all, agreed, price)!;
    expect(gap.works.map((w) => [w.name, w.from.id])).toEqual([['Solib berish', 'g']]);
    // 12 000 ichida kelishilgan ish (1 000) bor — yuvishning o‘zi aytiladi.
    expect(gap.price).toMatchObject({ value: 11000 });
    expect(agreedWorkIds(jun, agreed)).toEqual([]);
  });

  it('kelishilgan turning o‘zida, boshqa buyumda va kelishuvsiz — jim', () => {
    expect(agreementGap(oddiy, all, agreed, price)).toBeNull();
    expect(agreementGap(all[2]!, all, agreed, price)).toBeNull();
    expect(agreementGap(jun, all, null, null)).toBeNull();
  });

  it('shu turning o‘z kelishuvi bo‘lsa boshqasiniki aytilmaydi', () => {
    const own = [...agreed, { ...agreed[0]!, serviceId: 'jun', addonId: 'jun-solib' }];
    expect(agreementGap(jun, all, own, [...price, { serviceId: 'jun', unitPrice: '20000' }])).toBeNull();
  });
});
