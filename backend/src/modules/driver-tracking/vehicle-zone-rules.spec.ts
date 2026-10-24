import {
  ZONE_EXIT_MARGIN_M,
  awayFromBases,
  isReturnCheckTime,
  returnCheckDay,
  sanitizeZoneInput,
  zoneStep,
  type ZoneState,
} from './vehicle-zone-rules';

const sex = { lat: 41.3, lng: 69.25, radiusM: 150 };
/** Shimolga `m` metr. */
const at = (m: number) => ({ lat: sex.lat + m / 111_000, lng: sex.lng });

function run(distances: number[]) {
  let s: ZoneState = { inside: null, pending: 0 };
  const changes: string[] = [];
  for (const d of distances) {
    const r = zoneStep(s, sex, at(d));
    if (r.change) changes.push(r.change);
    s = { inside: r.inside, pending: r.pending };
  }
  return { state: s, changes };
}

describe('zoneStep', () => {
  it('birinchi kuzatuv hodisa bermaydi', () => {
    expect(run([20]).changes).toEqual([]);
    expect(run([20]).state.inside).toBe(true);
  });

  it('chiqish — chegaradan tashqarida ketma-ket ikki nuqta', () => {
    expect(run([20, 400]).changes).toEqual([]);
    expect(run([20, 400, 500]).changes).toEqual(['exit']);
  });

  it('darvoza oldida tebranish (chegara ± 20 m) — hodisa yo‘q', () => {
    expect(run([20, 140, 165, 145, 170, 150, 175]).changes).toEqual([]);
  });

  it('chiqib qaytdi — exit va enter', () => {
    expect(run([20, 400, 500, 900, 100, 50]).changes).toEqual([
      'exit',
      'enter',
    ]);
  });

  it('bitta adashgan nuqta sanoqni buzmaydi — oraliqda nol bo‘ladi', () => {
    expect(run([20, 400, 30, 400]).changes).toEqual([]);
  });

  it('chegara yonidagi birinchi nuqta — holat hali noma’lum', () => {
    expect(run([150 + ZONE_EXIT_MARGIN_M / 2]).state.inside).toBeNull();
  });
});

describe('sanitizeZoneInput', () => {
  it('nom, radius va joy majburiy', () => {
    expect(
      sanitizeZoneInput({ name: ' ', radiusM: 100, lat: 41, lng: 69 }, 'custom')
        .error,
    ).toBeTruthy();
    expect(
      sanitizeZoneInput(
        { name: 'Ombor', radiusM: 5, lat: 41, lng: 69 },
        'custom',
      ).error,
    ).toBeTruthy();
    expect(
      sanitizeZoneInput({ name: 'Ombor', radiusM: 100 }, 'custom').error,
    ).toBeTruthy();
    expect(
      sanitizeZoneInput(
        { name: 'Ombor', radiusM: 100, lat: 41.1234567, lng: 69, isBase: true },
        'custom',
      ).value,
    ).toEqual({
      name: 'Ombor',
      lat: 41.123457,
      lng: 69,
      radiusM: 100,
      isBase: true,
    });
  });

  it('sex hududi — markazsiz va doim baza', () => {
    expect(
      sanitizeZoneInput(
        { name: 'Sex', radiusM: 200, lat: 1, lng: 1, isBase: false },
        'workshop',
      ).value,
    ).toEqual({
      name: 'Sex',
      lat: null,
      lng: null,
      radiusM: 200,
      isBase: true,
    });
  });
});

describe('awayFromBases', () => {
  it('bazada (zaxira bilan) — null, uzoqda — masofa', () => {
    expect(awayFromBases(at(100), [sex])).toBeNull();
    expect(awayFromBases(at(170), [sex])).toBeNull();
    expect(awayFromBases(at(1150), [sex])?.awayM).toBeGreaterThan(990);
  });

  it('ikki bazadan biri yetarli; bazasi yo‘q korxona — hukm yo‘q', () => {
    const ombor = { ...at(5000), radiusM: 100 };
    expect(awayFromBases(at(5000), [sex, ombor])).toBeNull();
    expect(awayFromBases(at(5000), [])).toBeNull();
  });
});

describe('qaytish tekshiruvi vaqti', () => {
  it('soatdan keyin 3 soat ichida', () => {
    expect(isReturnCheckTime(20 * 60 + 59, '21:00')).toBe(false);
    expect(isReturnCheckTime(21 * 60, '21:00')).toBe(true);
    expect(isReturnCheckTime(23 * 60 + 59, '21:00')).toBe(true);
    expect(isReturnCheckTime(1, '21:00')).toBe(false);
  });

  it('yarim tundan o‘tgan oyna — o‘sha kechga yoziladi', () => {
    expect(isReturnCheckTime(60, '23:00')).toBe(true);
    // 2026-10-24 19:00 UTC = 25-oktabr 00:00 Toshkent → 24-oktabr kechi.
    expect(returnCheckDay(new Date('2026-10-24T19:00:00Z'), '23:00')).toBe(
      '2026-10-24',
    );
    expect(returnCheckDay(new Date('2026-10-24T16:30:00Z'), '21:00')).toBe(
      '2026-10-24',
    );
  });
});
