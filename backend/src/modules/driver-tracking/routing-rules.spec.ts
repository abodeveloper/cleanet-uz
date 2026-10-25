import {
  approxLeg,
  osrmCoords,
  pairKey,
  parseOsrmTable,
  straightKm,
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
