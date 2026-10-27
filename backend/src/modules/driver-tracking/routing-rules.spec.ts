import { readFileSync } from 'fs';
import { join } from 'path';
import {
  STOP_SERVICE_MIN,
  approxLeg,
  minutesCostMatrix,
  optimizeVisitOrder,
  osrmCoords,
  pairKey,
  parseOsrmTable,
  planTimedRoute,
  straightKm,
  twoOptOpen,
} from './routing-rules';

const A = { lat: 40.1325, lng: 65.3622 };
const B = { lat: 40.1035, lng: 65.379 };

describe('yo‘l bo‘ylab masofa', () => {
  it('OSRM javobi — km va daqiqa', () => {
    // Haqiqiy javob (routing.openstreetmap.de): 3897,5 m, 402,5 s.
    const m = parseOsrmTable(
      { code: 'Ok', distances: [[3897.5, null]], durations: [[402.5, null]] },
      1,
      2,
    );
    expect(m?.[0][0]).toEqual({ km: 3.9, minutes: 7, approx: false });
    expect(m?.[0][1]).toBeNull();
    expect(parseOsrmTable({ code: 'NoRoute' }, 1, 1)).toBeNull();
  });

  it('xizmat yo‘q — to‘g‘ri chiziq ×1,3, «≈»', () => {
    expect(straightKm(A, B)).toBeCloseTo(3.5, 1);
    const leg = approxLeg(A, B);
    expect(leg.approx).toBe(true);
    expect(leg.km).toBeCloseTo(4.5, 0);
  });

  it('kesh kaliti ~55 m katakda, koordinata lng,lat tartibida', () => {
    expect(pairKey(A, B)).toBe(pairKey({ lat: 40.13251, lng: 65.36219 }, B));
    expect(osrmCoords([A])).toBe('65.36220,40.13250');
  });
});

describe('optimizeVisitOrder', () => {
  it('startga eng yaqinidan boshlab ketma-ket', () => {
    // 0──10──1
    // │      │
    // 5      1
    // │      │
    // 2──2───3
    const cost = [
      [0, 10, 5, 12],
      [10, 0, 12, 1],
      [5, 12, 0, 2],
      [12, 1, 2, 0],
    ];
    // start→2 eng yaqin (1), keyin 3, keyin 1
    expect(optimizeVisitOrder(cost, [9, 8, 1, 7])).toEqual([2, 3, 1, 0]);
  });

  it('2-opt kesishni ochadi', () => {
    const cost = [
      [0, 1, 10, 1],
      [1, 0, 1, 10],
      [10, 1, 0, 1],
      [1, 10, 1, 0],
    ];
    // 0-2-1-3 kesishgan; 0-1-2-3 yaxshi
    expect(twoOptOpen([0, 2, 1, 3], cost)).toEqual([0, 1, 2, 3]);
  });

  it('daqiqa matritsasini yo‘l oyoqlaridan oladi', () => {
    expect(
      minutesCostMatrix([
        [
          { km: 1, minutes: 3, approx: false },
          { km: 2, minutes: 5, approx: true },
        ],
      ]),
    ).toEqual([[3, 5]]);
  });
});

describe('planTimedRoute — kelishilgan vaqt bilan reys', () => {
  // 3 manzil, har biri orasida 10 daqiqa; startdan 0 → 5, 1 → 10, 2 → 30.
  const cost = [
    [0, 10, 10],
    [10, 0, 10],
    [10, 10, 0],
  ];
  const start = [5, 10, 30];

  it('vaqtli manzillar vaqti tartibida — yo‘l qisqaroq bo‘lsa ham', () => {
    // 2 — 20 daqiqadan keyin kelishilgan, 0 — 3 soatdan keyin.
    const plan = planTimedRoute(cost, start, [180, null, 20]);
    expect(plan.order.indexOf(2)).toBeLessThan(plan.order.indexOf(0));
    expect(plan.late).toEqual([]);
  });

  it('vaqtsiz manzil kechikish keltirmaydigan joyga qo‘yiladi', () => {
    // 0 — 10 daqiqada kelishilgan (start 5 → ulguradi), vaqtsiz 1 undan KEYIN.
    const plan = planTimedRoute(cost, start, [10, null, null]);
    expect(plan.order[0]).toBe(0);
    expect(plan.late).toEqual([]);
  });

  it('ulgurmaydigan manzil «kechikadi» deb qaytadi, yetib borish vaqti bilan', () => {
    // 2 ga startdan 30 daqiqa, kelishilgan — hozirdan 15 daqiqa oldin.
    const plan = planTimedRoute(cost, start, [null, null, -15]);
    expect(plan.late).toEqual([2]);
    // Vaqtsiz manzillar kechikkan manzilni yanada kechiktirmaydi:
    // 0 orqali (5 + 10 tushirish + 10) 25 da — to'g'ridan-to'g'ri 30 dan tezroq.
    expect(plan.arrival[2]).toBe(25);
    expect(plan.order.indexOf(2)).toBeLessThan(plan.order.indexOf(1));
  });

  it('vaqtli manzil yo‘q — eski eng qisqa yo‘l', () => {
    const plan = planTimedRoute(cost, start, [null, null, null]);
    expect(plan.order).toEqual(optimizeVisitOrder(cost, start));
    // Har manzilda turish keyingisiga qo'shiladi.
    expect(plan.arrival[plan.order[1]]).toBe(
      start[plan.order[0]] + STOP_SERVICE_MIN + cost[plan.order[0]][plan.order[1]],
    );
  });

  it('optimallash kelishilgan vaqtni o‘qiydi va kechikishni qaytaradi', () => {
    const read = (f: string) =>
      readFileSync(join(__dirname, '../orders', f), 'utf8');
    const slice = (src: string, from: string, to: string) =>
      src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
    // Reja BITTA joyda — yetkazish ham, olib kelish ham shuni chaqiradi.
    const planner = read('order-stop-route.service.ts');
    expect(planner).toContain('planTimedRoute(');
    expect(planner).toContain('late:');
    const delivery = slice(
      read('order-delivery.service.ts'),
      'async optimizeDeliveryStops(',
      'private async openDeliveryStops(',
    );
    expect(delivery).toContain('o.delivery_scheduled_at');
    expect(delivery).toContain('this.stopRoute.plan(');
    expect(delivery).toContain('late:');
    const pickup = slice(
      read('order-intake.service.ts'),
      'async optimizePickupStops(',
      'private openPickupStops(',
    );
    expect(pickup).toContain('scheduledAt: o.pickupScheduledAt');
    expect(pickup).toContain('this.stopRoute.plan(');
    expect(pickup).toContain('late:');
  });
});
