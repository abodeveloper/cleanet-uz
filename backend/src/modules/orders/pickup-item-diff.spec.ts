import {
  highestItemIndex,
  labelOutdated,
  planPickupItems,
} from './pickup-item-diff';

const GILAM = '00000000-0000-4000-8000-000000000001';
const ADYOL = '00000000-0000-4000-8000-000000000002';

const item = (id: string, serviceId: string, n: number, printed = false) => ({
  id,
  serviceId,
  shortId: `7-${n}`,
  labelPrintedAt: printed ? new Date() : null,
});

describe('planPickupItems', () => {
  it('keeps items named by itemId, adds new lines, removes the rest', () => {
    const drafts = [
      item('a', GILAM, 1, true),
      item('b', GILAM, 2, true),
      item('c', ADYOL, 3, true),
    ];
    const plan = planPickupItems(drafts, [
      { itemId: 'a', serviceId: GILAM, quantity: 1, width: 2, length: 3 },
      { itemId: 'c', serviceId: ADYOL, quantity: 1 },
      { serviceId: ADYOL, quantity: 2 },
    ]);
    expect(plan.keep.map((k) => k.item.id)).toEqual(['a', 'c']);
    expect(plan.keep[0].line).toMatchObject({ width: 2, length: 3 });
    expect(plan.create).toEqual([
      expect.objectContaining({ serviceId: ADYOL, quantity: 2 }),
    ]);
    expect(plan.remove.map((i) => i.id)).toEqual(['b']);
  });

  it('kept line with quantity N keeps one item and creates N-1', () => {
    const plan = planPickupItems(
      [item('a', GILAM, 1, true)],
      [{ itemId: 'a', serviceId: GILAM, quantity: 3 }],
    );
    expect(plan.keep).toHaveLength(1);
    expect(plan.keep[0].line.quantity).toBe(1);
    expect(plan.create).toEqual([
      expect.objectContaining({ serviceId: GILAM, quantity: 2 }),
    ]);
    expect(plan.remove).toEqual([]);
  });

  it('printed item with a changed service is replaced — its label names the old service', () => {
    const plan = planPickupItems(
      [item('a', GILAM, 1, true)],
      [{ itemId: 'a', serviceId: ADYOL, quantity: 1 }],
    );
    expect(plan.keep).toEqual([]);
    expect(plan.create).toEqual([
      expect.objectContaining({ serviceId: ADYOL, quantity: 1 }),
    ]);
    expect(plan.remove.map((i) => i.id)).toEqual(['a']);
  });

  it('driver (relabel): the printed item stays, only its label gets outdated', () => {
    const plan = planPickupItems(
      [item('a', GILAM, 1, true)],
      [{ itemId: 'a', serviceId: ADYOL, quantity: 1 }],
      true,
    );
    expect(plan.keep.map((k) => k.item.id)).toEqual(['a']);
    expect(plan.remove).toEqual([]);
  });

  it('unprinted item may change service and stay', () => {
    const plan = planPickupItems(
      [item('a', GILAM, 1)],
      [{ itemId: 'a', serviceId: ADYOL, quantity: 1 }],
    );
    expect(plan.keep.map((k) => k.item.id)).toEqual(['a']);
    expect(plan.remove).toEqual([]);
  });

  it('the same itemId on two lines keeps the item once', () => {
    const plan = planPickupItems(
      [item('a', GILAM, 1)],
      [
        { itemId: 'a', serviceId: GILAM, quantity: 1 },
        { itemId: 'a', serviceId: GILAM, quantity: 1 },
      ],
    );
    expect(plan.keep).toHaveLength(1);
    expect(plan.create).toHaveLength(1);
    expect(plan.create[0].itemId).toBeUndefined();
  });

  it('lines without itemId (old clients) replace everything, as before', () => {
    const plan = planPickupItems(
      [item('a', GILAM, 1, true)],
      [{ serviceId: GILAM, quantity: 1 }],
    );
    expect(plan.keep).toEqual([]);
    expect(plan.remove.map((i) => i.id)).toEqual(['a']);
  });
});

describe('highestItemIndex', () => {
  it('uses the highest number, not the count — a gap must not repeat a number', () => {
    expect(highestItemIndex([{ shortId: '7-1' }, { shortId: '7-3' }])).toBe(3);
  });

  it('falls back to the count when numbers are unreadable', () => {
    expect(highestItemIndex([{ shortId: 'x' }, { shortId: 'y' }])).toBe(2);
    expect(highestItemIndex([])).toBe(0);
  });
});

describe('planPickupItems — addons per item', () => {
  it('splits «first N items» between the kept item and the new ones', () => {
    const plan = planPickupItems(
      [item('a', GILAM, 1, true)],
      [
        {
          itemId: 'a',
          serviceId: GILAM,
          quantity: 3,
          addons: [
            { addonId: 'yigib', count: 2 },
            { addonId: 'solib', count: 0 },
          ],
        },
      ],
    );
    expect(plan.keep[0].line.addons).toEqual([
      { addonId: 'yigib', count: 1 },
      { addonId: 'solib', count: 0 },
    ]);
    expect(plan.create[0].addons).toEqual([
      { addonId: 'yigib', count: 1 },
      { addonId: 'solib', count: 0 },
    ]);
  });

  it('a line without addons keeps following the order agreement', () => {
    const plan = planPickupItems(
      [item('a', GILAM, 1)],
      [{ itemId: 'a', serviceId: GILAM, quantity: 2 }],
    );
    expect(plan.keep[0].line.addons).toBeUndefined();
    expect(plan.create[0].addons).toBeUndefined();
  });
});

describe('planPickupItems — omitted addons keep the item’s own', () => {
  it('a kept item with its own work keeps it when the line says nothing', () => {
    const own = {
      ...item('a', GILAM, 1),
      addons: [
        {
          serviceId: GILAM,
          addonId: 'yigib',
          name: 'Yig‘ib olish',
          price: '1000.00',
          leg: 'pickup' as const,
        },
      ],
    };
    const plan = planPickupItems(
      [own],
      [{ itemId: 'a', serviceId: GILAM, quantity: 1 }],
    );
    expect(plan.keep[0].line.addons).toEqual([{ addonId: 'yigib', count: 1 }]);
  });

  it('a changed service drops the old service’s work — it has none of it', () => {
    const own = {
      ...item('a', GILAM, 1),
      addons: [
        {
          serviceId: GILAM,
          addonId: 'yigib',
          name: 'Yig‘ib olish',
          price: '1000.00',
          leg: 'pickup' as const,
        },
      ],
    };
    const plan = planPickupItems(
      [own],
      [{ itemId: 'a', serviceId: ADYOL, quantity: 1 }],
    );
    expect(plan.keep[0].line.addons).toBeUndefined();
  });
});

describe('labelOutdated', () => {
  const was = {
    serviceId: GILAM,
    width: '3.00',
    length: '4.00',
    area: '12.00',
  };

  it('same size written differently is not a change', () => {
    expect(
      labelOutdated(was, { ...was, width: '3', length: '4', area: '12' }),
    ).toBe(false);
  });

  it('size, weight or service changes what the label says', () => {
    expect(labelOutdated(was, { ...was, length: '5', area: '15' })).toBe(true);
    expect(labelOutdated(was, { ...was, serviceId: ADYOL })).toBe(true);
    const kg = { serviceId: GILAM, width: null, length: null, area: null };
    expect(labelOutdated(kg, { ...kg, area: '3.5' })).toBe(true);
  });
});
