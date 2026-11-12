import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type {
  LogisticsAttentionItem,
  LogisticsDriver,
  LogisticsOrderCard,
} from './api/operations.api';
import { canHandOff, driverRoute } from './logistics-board';
import {
  deskAttention,
  deskRows,
  deskStateLabel,
  driverDeskState,
  driverSideIssue,
  offDuty,
  queueRows,
} from './logistics-desk';

const NOW = Date.parse('2026-10-27T10:00:00Z');
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

const order = (id: string, extra: Partial<LogisticsOrderCard> = {}): LogisticsOrderCard => ({
  id,
  orderNumber: Number(id.replace(/\D/g, '')) || 1,
  status: 'pending',
  orderType: 'standard',
  isUrgent: false,
  customerName: `Mijoz ${id}`,
  customerPhone: null,
  address: null,
  scheduledAt: null,
  phase: 'pickup',
  stage: 'assigned',
  step: 'assigned',
  driverId: 'd1',
  urgency: null,
  late: false,
  since: ago(10),
  customerLat: 41.3,
  customerLng: 69.2,
  ...extra,
});

const steps = {
  pickupAssigned: 0,
  pickupEnRoute: 0,
  pickupInVan: 0,
  pickupHandedOver: 0,
  deliveryAssigned: 0,
  deliveryInVan: 0,
  deliveryEnRoute: 0,
  deliveryReturning: 0,
};

const driver = (
  id: string,
  orders: LogisticsOrderCard[] = [],
  extra: Partial<LogisticsDriver> = {},
): LogisticsDriver => ({
  workerId: id,
  workerName: `Haydovchi ${id}`,
  phone: '+998900000000',
  presence: 'working',
  presenceSource: 'activity',
  checkedInAt: null,
  checkedOutAt: null,
  vehicle: null,
  steps,
  location: { lat: 41.3, lng: 69.21, at: ago(1), source: 'phone' },
  doneToday: 0,
  onHand: 0,
  status: orders.length ? 'busy' : 'idle',
  totalActive: orders.length,
  overdue: 0,
  pickup: { assigned: 0, enRoute: 0, orders: orders.filter((o) => o.phase === 'pickup') },
  delivery: {
    assigned: 0,
    enRoute: 0,
    overdue: 0,
    orders: orders.filter((o) => o.phase === 'delivery'),
  },
  ...extra,
});

describe('haydovchi holati — bitta jumla', () => {
  it('ishi yo‘q — bo‘sh', () => {
    expect(driverDeskState(driver('d1'), [], NOW)).toMatchObject({ key: 'idle', tone: 'idle' });
  });

  it('mijozga ketyapti; yetib kelsa — «Mijoz oldida», vaqt yetib kelgandan', () => {
    const road = order('o1', { step: 'en_route', since: ago(30) });
    expect(driverDeskState(driver('d1', [road]), [], NOW)).toMatchObject({
      key: 'pickupRoad',
      minutes: 30,
      tone: 'road',
    });
    const there = { ...road, visit: { atCustomerSince: ago(5), mismatchM: null } };
    expect(driverDeskState(driver('d1', [there]), [], NOW)).toMatchObject({
      key: 'atCustomer',
      minutes: 5,
    });
  });

  it('ishda emas — qo‘lida ish bo‘lsa ham «kelmagan», «boshlamagan» emas', () => {
    const d = driver('d1', [order('o1')], { presence: 'off' });
    expect(driverDeskState(d, [], NOW)).toMatchObject({ key: 'off', tone: 'warn', order: null });
    expect(driverDeskState(driver('d2', [], { presence: 'left' }), [], NOW).key).toBe('left');
  });

  it('ish hali boshlanmagan — «kelmagan» emas, kulrang «hali kelmagan · ish 09:00 da»', () => {
    const d = driver('d1', [order('o1')], {
      presence: 'off',
      away: false,
      startsAt: '2026-10-27T04:00:00.000Z',
    });
    const state = driverDeskState(d, [], NOW);
    expect(state).toMatchObject({ key: 'notYet', tone: 'off', order: null });
    const t = (k: string, p?: Record<string, string | number>) => (p ? `${k}|${p.time}` : k);
    expect(deskStateLabel(t, state)).toBe('operations.logistics.desk.state.notYetAt|09:00');
    // Eski server (`away` yo'q) — avvalgidek «kelmagan».
    expect(driverDeskState(driver('d2', [order('o2')], { presence: 'off' }), [], NOW).key).toBe('off');
  });

  it('muammo bo‘lsa nuqta rangi muammoniki', () => {
    const o = order('o1', { step: 'en_route' });
    const issue: LogisticsAttentionItem = { kind: 'stuck_en_route', severity: 'bad', orderId: 'o1' };
    expect(driverDeskState(driver('d1', [o]), [issue], NOW).tone).toBe('bad');
  });
});

describe('jadval qatorlari', () => {
  it('muammolilar tepada, ishda emas va ishsizlar jadvalga chiqmaydi', () => {
    const report = {
      drivers: [
        driver('a'),
        driver('b', [order('o2', { step: 'en_route', driverId: 'b' })]),
        driver('c', [order('o3', { driverId: 'c' })]),
        driver('d', [], { presence: 'off' }),
      ],
      attention: [{ kind: 'driver_overdue', severity: 'bad', orderId: 'o3' } as LogisticsAttentionItem],
    };
    expect(deskRows(report, NOW).map((r) => r.driver.workerId)).toEqual(['c', 'b', 'a']);
    expect(offDuty(report).map((d) => d.workerId)).toEqual(['d']);
  });

  it('reys ichida — haydovchi qo‘ygan tartib', () => {
    const d = driver('d1', [
      order('o1', { phase: 'delivery', step: 'in_van', stopRank: 2 }),
      order('o2', { phase: 'delivery', step: 'in_van', stopRank: 1 }),
      order('o3', { phase: 'delivery', step: 'en_route', stopRank: 3 }),
    ]);
    expect(driverRoute(d).map((o) => o.id)).toEqual(['o3', 'o2', 'o1']);
  });
});

describe('«sizni kutmoqda» — takrorsiz', () => {
  it('berilmagan kechikkanlar va bir haydovchining kechikkanlari bitta qator', () => {
    const items: LogisticsAttentionItem[] = [
      { kind: 'unassigned_overdue', severity: 'bad', orderId: 'q1' },
      { kind: 'unassigned_overdue', severity: 'bad', orderId: 'q2' },
      { kind: 'driver_overdue', severity: 'bad', orderId: 'a', orderNumber: 5, driverId: 'd1', driverName: 'Bekzod' },
      { kind: 'driver_overdue', severity: 'bad', orderId: 'b', orderNumber: 6, driverId: 'd1', driverName: 'Bekzod' },
      { kind: 'driver_overdue', severity: 'bad', orderId: 'c', orderNumber: 7, driverId: 'd2' },
      { kind: 'missing_coords', severity: 'warn', orderId: 'm' },
    ];
    const out = deskAttention(items);
    expect(out.map((e) => e.type)).toEqual(['queueOverdue', 'driverOverdue', 'item', 'item']);
    expect(out[1]).toMatchObject({ driverName: 'Bekzod', orderNumbers: [5, 6] });
  });

  it('bitta buyurtma — bitta qator: qaror kutayotgani, keyin jiddiyrog‘i', () => {
    const out = deskAttention([
      { kind: 'signal_lost', severity: 'warn', orderId: 'o1', driverId: 'd1' },
      { kind: 'stuck_en_route', severity: 'bad', orderId: 'o1', driverId: 'd1' },
      { kind: 'return_request', severity: 'warn', orderId: 'o2', driverId: 'd1' },
      { kind: 'driver_overdue', severity: 'bad', orderId: 'o2', driverId: 'd1' },
      { kind: 'absent_holds', severity: 'bad', driverId: 'd2' },
    ]);
    expect(out.map((e) => (e.type === 'item' ? e.item.kind : e.type))).toEqual([
      'stuck_en_route',
      'return_request',
      'absent_holds',
    ]);
  });

  it('bitta berilmagan kechikkan — o‘z qatori (guruh emas)', () => {
    const out = deskAttention([{ kind: 'unassigned_overdue', severity: 'bad', orderId: 'q1' }]);
    expect(out).toEqual([{ type: 'item', item: expect.objectContaining({ orderId: 'q1' }) }]);
  });
});

describe('berilmagan ishlar', () => {
  it('kechikkan → shoshilinch → qolgani; tavsiya faqat ishdagi haydovchidan', () => {
    const report = {
      drivers: [driver('off', [], { presence: 'off' }), driver('busy', [order('x')])],
      unassigned: {
        pickup: [order('p1', { step: 'pool', driverId: null }), order('p2', { step: 'pool', driverId: null, late: true })],
        delivery: [order('d1', { phase: 'delivery', step: 'pool', driverId: null, isUrgent: true })],
      },
    };
    const rows = queueRows(report);
    expect(rows.map((r) => r.order.id)).toEqual(['p2', 'd1', 'p1']);
    expect(rows[0].suggestion?.driver.workerId).toBe('busy');
  });
});

describe('sahifa', () => {
  it('sudrab tashlash yo‘q, xarita alohida sahifa', () => {
    const page = readFileSync(
      join(__dirname, '../../pages/operations/OperationsLogisticsPage.tsx'),
      'utf8',
    );
    expect(page).not.toMatch(/draggable|onDrop|dataTransfer/);
    expect(page).toContain('/operations/logistics/map');
  });
});

describe('qizil nuqtaning sababi', () => {
  it('hozirgi ish vaqtida, boshqa buyurtma kechikkan — sabab o‘sha buyurtma', () => {
    const road = order('o1', { step: 'en_route' });
    const late = order('o2', { orderNumber: 199 });
    const d = driver('d1', [road, late]);
    const issues: LogisticsAttentionItem[] = [
      { kind: 'driver_overdue', severity: 'bad', orderId: 'o2', orderNumber: 199 },
    ];
    const state = driverDeskState(d, issues, NOW);
    expect(state).toMatchObject({ key: 'pickupRoad', tone: 'bad' });
    expect(driverSideIssue(d, state, issues)?.item.orderNumber).toBe(199);
  });

  it('muammo hozirgi buyurtmaning o‘zida yoki «ishda emas» — alohida satr yo‘q', () => {
    const road = order('o1', { step: 'en_route' });
    const d = driver('d1', [road]);
    const own: LogisticsAttentionItem[] = [{ kind: 'stuck_en_route', severity: 'bad', orderId: 'o1' }];
    expect(driverSideIssue(d, driverDeskState(d, own, NOW), own)).toBeNull();
    const absent: LogisticsAttentionItem[] = [{ kind: 'absent_holds', severity: 'bad', driverId: 'd1' }];
    const off = driver('d1', [order('o3')], { presence: 'off' });
    expect(driverSideIssue(off, driverDeskState(off, absent, NOW), absent)).toBeNull();
  });
});

describe('hammasini boshqasiga berish — nima o‘tadi', () => {
  const o = (phase: 'pickup' | 'delivery', step: string) =>
    ({ phase, step, orphan: false, driverId: 'd1' }) as never;
  it('tayinlangan va gilami hali mijozdagi «Yo‘lda» o‘tadi, mashinadagi qoladi', () => {
    expect(canHandOff(o('pickup', 'assigned'))).toBe(true);
    expect(canHandOff(o('delivery', 'assigned'))).toBe(true);
    expect(canHandOff(o('pickup', 'en_route'))).toBe(true);
    expect(canHandOff(o('pickup', 'in_van'))).toBe(false);
    expect(canHandOff(o('delivery', 'in_van'))).toBe(false);
    expect(canHandOff(o('delivery', 'en_route'))).toBe(false);
  });
});
