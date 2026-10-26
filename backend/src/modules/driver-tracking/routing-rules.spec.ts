import {
  approxLeg,
  minutesCostMatrix,
  optimizeVisitOrder,
  osrmCoords,
  pairKey,
  parseOsrmTable,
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
