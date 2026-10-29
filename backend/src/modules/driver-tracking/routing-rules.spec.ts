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
  planGroupedRoute,
  planTimedRoute,
  routeGain,
  simulateRoute,
  stopServiceMinutes,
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
  // Aniq vaqt: boshidan 30 daqiqa muhlat (`windowDeadline`).
  const at = (m: number) => ({ open: m, close: m + 30, exact: true });
  // 3 manzil, har biri orasida 10 daqiqa; startdan 0 → 5, 1 → 10, 2 → 30.
  const cost = [
    [0, 10, 10],
    [10, 0, 10],
    [10, 10, 0],
  ];
  const start = [5, 10, 30];

  it('vaqtli manzillar vaqti tartibida — yo‘l qisqaroq bo‘lsa ham', () => {
    // 2 — 20 daqiqadan keyin kelishilgan, 0 — 3 soatdan keyin.
    const plan = planTimedRoute(cost, start, [at(180), null, at(20)]);
    expect(plan.order.indexOf(2)).toBeLessThan(plan.order.indexOf(0));
    expect(plan.late).toEqual([]);
  });

  it('vaqtsiz manzil kechikish keltirmaydigan joyga qo‘yiladi', () => {
    // 0 — 10 daqiqada kelishilgan (start 5 → ulguradi), vaqtsiz 1 undan KEYIN.
    const plan = planTimedRoute(cost, start, [at(10), null, null]);
    expect(plan.order[0]).toBe(0);
    expect(plan.late).toEqual([]);
  });

  it('ulgurmaydigan manzil «kechikadi» deb qaytadi, yetib borish vaqti bilan', () => {
    // 2 ga startdan 30 daqiqa, kelishilgan — hozirdan 15 daqiqa oldin.
    const plan = planTimedRoute(cost, start, [null, null, at(-45)]);
    expect(plan.late).toEqual([2]);
    // Vaqtsiz manzillar kechikkan manzilni yanada kechiktirmaydi:
    // 0 orqali (5 + 10 tushirish + 10) 25 da — to'g'ridan-to'g'ri 30 dan tezroq.
    expect(plan.arrival[2]).toBe(25);
    expect(plan.order.indexOf(2)).toBeLessThan(plan.order.indexOf(1));
  });

  it('«kun davomida» — vaqtli manzillar orasida eng arzon joyga, oxiriga emas', () => {
    // 2 — 20 daqiqadan keyin aniq; 1 — kun davomida (keng oraliq) va
    // startdan 2 gacha yo'l ustida: avval 1, keyin 2 — hech kim kechikmaydi.
    const cost2 = [
      [0, 10, 10],
      [10, 0, 5],
      [10, 5, 0],
    ];
    const plan = planTimedRoute(cost2, [5, 3, 30], [null, { open: -600, close: 600 }, at(20)]);
    expect(plan.order.indexOf(1)).toBeLessThan(plan.order.indexOf(2));
    expect(plan.late).toEqual([]);
  });

  it('oraliq boshidan oldin borilmaydi — kutish hisobga olinadi', () => {
    // 0 — 120..300 daqiqa oralig'ida, 1 — vaqtsiz. Avval 1 (kutmasdan).
    const plan = planTimedRoute(cost, start, [{ open: 120, close: 300 }, null, null]);
    expect(plan.order[0]).not.toBe(0);
    expect(plan.arrival[0]).toBe(120);
    expect(plan.late).toEqual([]);
  });

  it('kechikish oraliq OXIRIDAN — ichida yetib borish kechikish emas', () => {
    const plan = planTimedRoute(cost, start, [{ open: -60, close: 4 }, null, null]);
    // Startdan 0 ga 5 daqiqa, chegara 4 — 1 daqiqa kechikadi.
    expect(plan.late).toEqual([0]);
    const ok = planTimedRoute(cost, start, [{ open: -60, close: 5 }, null, null]);
    expect(ok.late).toEqual([]);
  });

  it('simulateRoute — berilgan tartibni o‘zgartirmaydi (haydovchi ekrani taxmini)', () => {
    // 2 → 0 → 1: startdan 2 ga 30, keyin 0 ga +10 xizmat +10 yo'l = 50.
    const r = simulateRoute(cost, start, [null, null, { open: -60, close: 20 }], [2, 0, 1]);
    expect(r.arrival[2]).toBe(30);
    expect(r.arrival[0]).toBe(50);
    expect(r.arrival[1]).toBe(70);
    expect(r.late).toEqual([2]);
    expect(r.finish).toBe(80);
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
    // Guruhli reja («Avval yetkazish» …) har guruh ichida planTimedRoute'ni chaqiradi.
    expect(planner).toContain('planGroupedRoute(');
    expect(read('../driver-tracking/routing-rules.ts')).toMatch(
      /export function planGroupedRoute[\s\S]*planTimedRoute\(/,
    );
    expect(planner).toContain('late:');
    const delivery = slice(
      read('order-delivery.service.ts'),
      'async optimizeDeliveryStops(',
      'private async openDeliveryStops(',
    );
    // Oraliq — uchala ustun (`time-window.util.ts`), boshi yolg'iz emas.
    expect(delivery).toContain('o.delivery_window_end');
    expect(delivery).toContain("orderWindow(");
    expect(delivery).toContain('this.stopRoute.plan(');
    expect(delivery).toContain('late:');
    const pickup = slice(
      read('order-intake.service.ts'),
      'async optimizePickupStops(',
      'private openPickupStops(',
    );
    expect(pickup).toContain("window: orderWindow(o, 'pickup')");
    expect(pickup).toContain('this.stopRoute.plan(');
    expect(pickup).toContain('late:');
  });
});

describe('stopServiceMinutes — manzilda turish korxona ma‘lumotidan', () => {
  it('kam namunada qotirilgan qiymat — «o‘rtacha» deyilmaydi', () => {
    expect(stopServiceMinutes([20, 25])).toEqual({ minutes: STOP_SERVICE_MIN, fromData: false });
  });

  it('median — bitta uzoq tashrif o‘rtachani buzmaydi', () => {
    expect(stopServiceMinutes([12, 14, 15, 16, 90])).toEqual({ minutes: 15, fromData: true });
    expect(stopServiceMinutes([10, 12, 13, 16, 18, 20])).toEqual({ minutes: 15, fromData: true });
  });

  it('chegaralar 3–45 daqiqa, noto‘g‘ri qiymatlar tashlanadi', () => {
    expect(stopServiceMinutes([1, 1, 1, 1, 2]).minutes).toBe(3);
    expect(stopServiceMinutes([60, 70, 80, 90, 100]).minutes).toBe(45);
    expect(stopServiceMinutes([NaN, -5, 0, 12, 12]).fromData).toBe(false);
  });
});

describe('routeGain — joriy tartib ↔ tizim tavsiyasi', () => {
  it('tavsiya sezilarli qisqa bo‘lsa — yaxshiroq', () => {
    const g = routeGain({ km: 62.8, finish: 300, late: 0 }, { km: 48, finish: 265, late: 0 });
    expect(g).toEqual({
      better: true,
      kmSaved: 14.8,
      minutesSaved: 35,
      lateFewer: 0,
      lateMinutesSaved: 0,
    });
  });
  it('arzimas farq (0,6 km, 3 daqiqa) — bir xil, bezovta qilinmaydi', () => {
    expect(routeGain({ km: 60.5, finish: 123, late: 1, lateMin: 20 }, { km: 59.9, finish: 120, late: 1, lateMin: 20 }).better).toBe(false);
  });
  it('kechikadiganlar soni bir xil, lekin bir soat kam kechikadi — yaxshiroq', () => {
    const g = routeGain({ km: 60.5, finish: 123, late: 1, lateMin: 400 }, { km: 59.9, finish: 120, late: 1, lateMin: 344 });
    expect(g.better).toBe(true);
    expect(g.lateMinutesSaved).toBe(56);
  });
  it('kechikishni kamaytirsa — km ko‘paysa ham yaxshiroq', () => {
    const g = routeGain({ km: 30, finish: 200, late: 2 }, { km: 33, finish: 210, late: 1 });
    expect(g.better).toBe(true);
    expect(g.lateFewer).toBe(1);
    expect(g.kmSaved).toBe(0);
  });
  it('tavsiya kechikishni ko‘paytirsa — hech qachon yaxshiroq emas', () => {
    expect(routeGain({ km: 40, finish: 300, late: 0 }, { km: 30, finish: 250, late: 1 }).better).toBe(false);
    expect(routeGain({ km: 40, finish: 300, late: 1, lateMin: 10 }, { km: 30, finish: 250, late: 1, lateMin: 60 }).better).toBe(false);
  });
  it('km tejaydi-yu, ancha kech tugaydi — yaxshiroq emas', () => {
    expect(routeGain({ km: 40, finish: 200, late: 0 }, { km: 35, finish: 230, late: 0 }).better).toBe(false);
  });
});

describe('guruhli reys — «Avval yetkazish» / «Aralash»', () => {
  // To'g'ri chiziqdagi 4 nuqta: 0 (eng yaqin) … 3 (eng uzoq), bir qadam 10 daqiqa.
  const pos = [1, 2, 3, 4];
  const cost = pos.map((a) => pos.map((b) => Math.abs(a - b) * 10));
  const start = pos.map((p) => p * 10);
  const none = [null, null, null, null];

  it('aralash — yo‘l bo‘yicha, guruhsiz', () => {
    expect(planGroupedRoute(cost, start, none, 5, [[0, 1, 2, 3]]).order).toEqual([0, 1, 2, 3]);
  });

  it('avval 2–3 (yetkazish), keyin 0–1 — yo‘l uzoqroq bo‘lsa ham guruh tartibi saqlanadi', () => {
    const plan = planGroupedRoute(cost, start, none, [5, 5, 8, 8], [[2, 3], [0, 1]]);
    expect(plan.order.slice(0, 2).sort()).toEqual([2, 3]);
    expect(plan.order.slice(2).sort()).toEqual([0, 1]);
    // Ikkinchi guruh birinchisining oxirgi nuqtasidan boshlanadi: 3 dan keyin 1, keyin 0.
    expect(plan.order).toEqual([2, 3, 1, 0]);
    // Har manzil o'z turishi bilan: 2 ga 30, +8 → 3 ga 48, +8 → 1 ga 76, +5 → 0 ga 91.
    expect(plan.arrival[1]).toBe(76);
    expect(plan.arrival[0]).toBe(91);
  });

  it('bo‘sh guruh o‘tkazib yuboriladi', () => {
    expect(planGroupedRoute(cost, start, none, 5, [[], [1, 0]]).order).toEqual([0, 1]);
  });
});
