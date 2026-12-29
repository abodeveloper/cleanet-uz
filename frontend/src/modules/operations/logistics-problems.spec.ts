import { describe, expect, it } from 'vitest';
import type {
  LogisticsAttentionItem,
  LogisticsAttentionKind,
  LogisticsDriver,
  LogisticsOrderCard,
} from './api/operations.api';
import {
  breakdownSplit,
  canGiveNewTime,
  deskProblems,
  nameToUz,
  problemCount,
  problemGroups,
  suggestDriver,
  waitingOrders,
} from './logistics-problems';

const order = (id: string, over: Partial<LogisticsOrderCard> = {}) =>
  ({
    id,
    orderNumber: Number(id.replace(/\D/g, '')) || 1,
    customerName: 'Mijoz',
    phase: 'pickup',
    step: 'assigned',
    late: false,
    isUrgent: false,
    urgency: 'today',
    driverId: 'd1',
    customerLat: 41.3,
    customerLng: 69.2,
    ...over,
  }) as LogisticsOrderCard;

const driver = (
  id: string,
  orders: LogisticsOrderCard[] = [],
  over: Partial<LogisticsDriver> = {},
) =>
  ({
    workerId: id,
    workerName: id,
    presence: 'working',
    onDuty: true,
    totalActive: orders.length,
    location: null,
    pickup: { orders: orders.filter((o) => o.phase === 'pickup') },
    delivery: { orders: orders.filter((o) => o.phase === 'delivery') },
    ...over,
  }) as LogisticsDriver;

const item = (
  kind: LogisticsAttentionKind,
  over: Partial<LogisticsAttentionItem> = {},
): LogisticsAttentionItem => ({ kind, severity: 'warn', ...over });

const board = (
  drivers: LogisticsDriver[],
  attention: LogisticsAttentionItem[],
  pool: LogisticsOrderCard[] = [],
) => ({
  drivers,
  attention,
  unassigned: {
    pickup: pool.filter((o) => o.phase === 'pickup'),
    delivery: pool.filter((o) => o.phase === 'delivery'),
  },
  failedVisits: [],
});

describe('«Hal qilish kerak»', () => {
  it('bir turdagilar bitta guruhda, mijoz kutib qolgani tepada', () => {
    const r = {
      ...board(
        [driver('d1', [order('o1'), order('o2')])],
        [
          item('missing_coords', { orderId: 'o9' }),
          item('driver_overdue', { severity: 'bad', orderId: 'o1', driverId: 'd1' }),
          item('driver_overdue', { severity: 'bad', orderId: 'o2', driverId: 'd1' }),
        ],
        [order('o9', { step: 'pool', driverId: null })],
      ),
      failedVisits: [
        { order: order('o5', { step: 'pool' }), reason: 'not_home', failedAt: '', driverName: null, note: null },
      ],
    };
    const groups = problemGroups(deskProblems(r));
    expect(groups.map((g) => `${g.kind} ${g.problems.length}`)).toEqual([
      'visit_failed 1',
      'driver_overdue 2',
      'missing_coords 1',
    ]);
    expect(problemCount(r)).toBe(4);
  });

  it('bitta buyurtma bir marta sanaladi, nuqtasi yo‘qligi kechikishni bosmaydi', () => {
    const problems = deskProblems(
      board(
        [driver('d1', [order('o1')])],
        [
          item('missing_coords', { orderId: 'o1' }),
          item('stuck_en_route', { orderId: 'o1', driverId: 'd1' }),
        ],
      ),
    );
    expect(problems.map((p) => p.kind)).toEqual(['stuck_en_route']);
  });

  it('hech bir berilmagan ish yo‘qolmaydi: kechikkani muammoda, qolgani navbatda', () => {
    const pool = [
      order('o1', { step: 'pool', late: true }),
      order('o2', { step: 'pool' }),
      order('o3', { step: 'pool', phase: 'delivery', isUrgent: true }),
    ];
    const r = board([], [item('unassigned_overdue', { severity: 'bad', orderId: 'o1' })], pool);
    expect(deskProblems(r).map((p) => p.order?.id)).toEqual(['o1']);
    expect(waitingOrders(r).map((o) => o.id)).toEqual(['o3', 'o2']);
  });
});

describe('muammoni yopadigan tugma', () => {
  const one = (kind: LogisticsAttentionKind, o: LogisticsOrderCard, over = {}) =>
    deskProblems(
      board([driver('d1', [o])], [item(kind, { orderId: o.id, driverId: 'd1', ...over })]),
    )[0];

  it('«Yangi vaqt» faqat server qabul qiladigan qadamda', () => {
    const steps = (phase: 'pickup' | 'delivery') =>
      (['pool', 'assigned', 'en_route', 'in_van', 'handed_over', 'returning'] as const).filter(
        (step) => canGiveNewTime({ phase, step }),
      );
    expect(steps('pickup')).toEqual(['pool', 'assigned', 'en_route']);
    expect(steps('delivery')).toEqual(['pool', 'assigned', 'en_route', 'in_van']);
  });

  it('kechikkan ish: yangi vaqt; boshqasiga berish faqat gilam qo‘lga olinmagan bo‘lsa', () => {
    expect(one('driver_overdue', order('o1'))).toMatchObject({
      primary: 'newTime',
      menu: ['reassign', 'openDriver', 'openOrder'],
    });
    expect(
      one('driver_overdue', order('o1', { phase: 'delivery', step: 'en_route' })).menu,
    ).toEqual(['openDriver', 'openOrder']);
  });

  it('mashinadagi gilam: yetkazishda yangi vaqt, tunab qolgan yoki olib kelishda yo‘q', () => {
    const van = (phase: 'pickup' | 'delivery') => order('o1', { phase, step: 'in_van' });
    expect(one('stuck_in_van', van('delivery')).primary).toBe('newTime');
    expect(one('stuck_in_van', van('pickup')).primary).toBeNull();
    expect(one('stuck_in_van', van('delivery'), { overnight: true }).primary).toBeNull();
  });

  it('ishga kelmagan haydovchida beradigan ish bo‘lmasa tugma ham yo‘q', () => {
    const absent = (o: LogisticsOrderCard) =>
      deskProblems(board([driver('d1', [o])], [item('absent_holds', { driverId: 'd1' })]))[0];
    expect(absent(order('o1')).primary).toBe('handOff');
    expect(absent(order('o1', { step: 'handed_over' })).primary).toBeNull();
  });
});

describe('to‘xtashdan qaytmagan haydovchi', () => {
  it('hamma ishini olish asosiy tugma emas', () => {
    const [p] = deskProblems(
      board([driver('d1', [order('o1')])], [item('pause_overrun', { driverId: 'd1' })]),
    );
    expect(p).toMatchObject({ primary: null, menu: ['handOff', 'openDriver'] });
  });
});

describe('kimga bersa bo‘ladi', () => {
  it('ishni boshlamagan, tugatayotgan va shu buyurtmani qaytargan odam aytilmaydi', () => {
    const o = order('o1', {
      step: 'pool',
      returned: { driverId: 'back', driverName: 'back', reason: null, note: null, at: '' },
    });
    const drivers = [
      driver('notyet', [], { onDuty: false }),
      driver('last', [], { lastOrders: true }),
      driver('back'),
      driver('off', [], { presence: 'off' }),
      driver('ok', [order('o7')]),
    ];
    expect(suggestDriver(o, drivers, null)?.driver.workerId).toBe('ok');
    expect(suggestDriver(o, drivers.slice(0, 4), null)).toBeNull();
  });

  it('yuki to‘lgan odam yaqin bo‘lsa ham aytilmaydi', () => {
    const o = order('o1', { step: 'pool' });
    const full = driver('full', [order('o2'), order('o3')], {
      location: { lat: 41.3, lng: 69.2, at: '', source: 'phone' },
    });
    const limits = { pickupAhead: 2 };
    expect(suggestDriver(o, [full, driver('far')], limits)?.driver.workerId).toBe('far');
    expect(suggestDriver(o, [full], limits)).toBeNull();
  });

  it('ism qo‘shimchasi', () => {
    expect(['Davron', 'Otabek', 'Toʻlqinbek', 'Shafoq', 'Отабек', 'Даврон', 'Фаррух'].map(nameToUz)).toEqual([
      'Davronga',
      'Otabekka',
      'Toʻlqinbekka',
      'Shafoqqa',
      'Отабекка',
      'Давронга',
      'Фаррухга',
    ]);
  });
});

describe('buzilgan mashina', () => {
  const orders = [
    order('o1', { step: 'in_van' }),
    order('o2', { phase: 'delivery', step: 'in_van' }),
    order('o3', { phase: 'delivery', step: 'en_route' }),
    order('o4'),
    order('o5', { step: 'en_route' }),
    order('o6', { step: 'handed_over' }),
    order('o7', { phase: 'delivery', step: 'in_van', urgency: 'upcoming' }),
  ];
  const broken = item('vehicle_broken', { faultId: 'f1', driverId: 'd1', brokenDriverId: 'd1' });
  const d1 = driver('d1', orders, { broken: true });

  it('borib olinadigani va darrov o‘tadigani ajratiladi', () => {
    const { cargo, ahead } = breakdownSplit(d1);
    expect(cargo.map((o) => o.id).sort()).toEqual(['o1', 'o2', 'o3']);
    expect(ahead.map((o) => o.id).sort()).toEqual(['o4', 'o5']);
  });

  it('ishda boshqa odam bo‘lsa — boshqasiga, bo‘lmasa mijozlarga yangi vaqt', () => {
    const primary = (others: LogisticsDriver[]) =>
      deskProblems(board([d1, ...others], [broken]))[0].primary;
    expect(primary([driver('d2')])).toBe('rescue');
    expect(primary([])).toBe('manyNewTimes');
    expect(primary([driver('d2', [], { broken: true })])).toBe('manyNewTimes');
    expect(primary([driver('d2', [], { presence: 'off' })])).toBe('manyNewTimes');
  });

  it('ro‘yxat tepasida va boshqa ish unga tavsiya qilinmaydi', () => {
    const late = item('driver_overdue', { orderId: 'o9', driverId: 'd2' });
    const r = board([d1, driver('d2', [order('o9')])], [late, broken]);
    expect(deskProblems(r).map((p) => p.kind)).toEqual(['vehicle_broken', 'driver_overdue']);
    expect(suggestDriver(order('o9'), [driver('d1', [], { broken: true })], null)).toBeNull();
  });
});
