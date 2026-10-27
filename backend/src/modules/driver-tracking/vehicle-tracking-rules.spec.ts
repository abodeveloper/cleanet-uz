import { readFileSync } from 'fs';
import { join } from 'path';
import {
  VEHICLE_MAX_POINT_AGE_MS,
  drivingStats,
  findStops,
  findTrips,
  isNewerFix,
  isVehicleMoving,
  nextMotionSince,
  normalizeTrackerId,
  parseTraccarEvent,
  parseTraccarForward,
  shouldAskVehicle,
  splitRouteByDrivers,
  summarizeDayByDriver,
  suggestVehicleId,
  vehicleCoversDriver,
} from './vehicle-tracking-rules';

const NOW = new Date('2026-10-21T10:00:00Z');
const at = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();

/** Traccar «position forwarding» JSON namunasi (keraklisi). */
function forward(position: Record<string, unknown>, uniqueId: unknown = '9172231112') {
  return {
    device: { id: 1, uniqueId, name: 'Damas' },
    position: {
      latitude: 41.31,
      longitude: 69.28,
      speed: 20,
      course: 90,
      valid: true,
      fixTime: at(-1),
      attributes: { ignition: true },
      ...position,
    },
  };
}

describe('normalizeTrackerId', () => {
  it('bo‘shliq va chiziq olib tashlanadi, yaroqsizi rad etiladi', () => {
    expect(normalizeTrackerId(' 9172 2311-12 ')).toBe('9172231112');
    expect(normalizeTrackerId('12')).toBeNull();
    expect(normalizeTrackerId('ID:9172')).toBeNull();
    expect(normalizeTrackerId(9172231112)).toBeNull();
  });
});

describe('parseTraccarForward', () => {
  it('tezlik uzeldan m/s ga, ACC va yo‘nalish o‘qiladi', () => {
    expect(parseTraccarForward(forward({}), NOW)).toEqual({
      trackerId: '9172231112',
      lat: 41.31,
      lng: 69.28,
      speed: 10.3,
      course: 90,
      ignition: true,
      batteryLevel: null,
      recordedAt: new Date(at(-1)),
    });
  });

  it('raqam bo‘lib kelgan uniqueId ham taniladi', () => {
    expect(parseTraccarForward(forward({}, 9172231112), NOW)?.trackerId).toBe('9172231112');
  });

  it('GPS joy topmagan (valid: false), (0,0), yaroqsiz vaqt — yozilmaydi', () => {
    expect(parseTraccarForward(forward({ valid: false }), NOW)).toBeNull();
    expect(parseTraccarForward(forward({ latitude: 0, longitude: 0 }), NOW)).toBeNull();
    expect(parseTraccarForward(forward({ fixTime: 'emas' }), NOW)).toBeNull();
    expect(parseTraccarForward(forward({ fixTime: at(10) }), NOW)).toBeNull();
    expect(parseTraccarForward({ position: null }, NOW)).toBeNull();
  });

  it('tracker xotirasidagi bir necha kunlik nuqta qabul qilinadi, juda eskisi yo‘q', () => {
    const days = VEHICLE_MAX_POINT_AGE_MS / 60_000;
    expect(parseTraccarForward(forward({ fixTime: at(-2 * 24 * 60) }), NOW)).not.toBeNull();
    expect(parseTraccarForward(forward({ fixTime: at(-days - 1) }), NOW)).toBeNull();
  });

  it('ACC ulanmagan trackerda o‘t holati noma‘lum (null), yolg‘on «o‘chiq» emas', () => {
    expect(parseTraccarForward(forward({ attributes: {} }), NOW)?.ignition).toBeNull();
  });
});

describe('isNewerFix', () => {
  it('xotiradan kechikib kelgan eski nuqta xaritadagi joyni orqaga qaytarmaydi', () => {
    const last = new Date(at(-1));
    expect(isNewerFix(null, { recordedAt: last })).toBe(true);
    expect(isNewerFix(last, { recordedAt: new Date(at(-30)) })).toBe(false);
    expect(isNewerFix(last, { recordedAt: new Date(at(0)) })).toBe(true);
  });
});

describe('nextMotionSince — holat qachondan', () => {
  const t0 = new Date('2026-10-27T10:00:00Z');
  const t1 = new Date('2026-10-27T10:05:00Z');
  const t2 = new Date('2026-10-27T12:00:00Z');

  it('birinchi nuqta — o‘sha vaqtdan', () => {
    expect(
      nextMotionSince({
        prevSpeedMs: null,
        prevFixAt: null,
        prevMotionSince: null,
        nextSpeedMs: 0,
        nextFixAt: t0,
      }),
    ).toBe(t0);
  });

  it('to‘xtab turgan mashina yangi signal yuborsa — vaqt saqlanadi', () => {
    expect(
      nextMotionSince({
        prevSpeedMs: 0,
        prevFixAt: t0,
        prevMotionSince: t0,
        nextSpeedMs: 0.5 / 3.6, // < 5 km/soat
        nextFixAt: t2,
      }),
    ).toBe(t0);
  });

  it('saqlangan vaqt yo‘q — null (nuqtalardan qidiriladi), «hozir» emas', () => {
    expect(
      nextMotionSince({
        prevSpeedMs: 0,
        prevFixAt: t0,
        prevMotionSince: null,
        nextSpeedMs: 0,
        nextFixAt: t2,
      }),
    ).toBeNull();
  });

  it('yurish → to‘xtash — yangi vaqt', () => {
    expect(
      nextMotionSince({
        prevSpeedMs: 40 / 3.6,
        prevFixAt: t0,
        prevMotionSince: t0,
        nextSpeedMs: 0,
        nextFixAt: t1,
      }),
    ).toBe(t1);
  });

  it('to‘xtash → yurish — yangi vaqt', () => {
    expect(
      nextMotionSince({
        prevSpeedMs: 0,
        prevFixAt: t0,
        prevMotionSince: t0,
        nextSpeedMs: 20 / 3.6,
        nextFixAt: t1,
      }),
    ).toBe(t1);
  });

  it('5 km/soat — harakat chegarasi', () => {
    expect(isVehicleMoving(4.9 / 3.6)).toBe(false);
    expect(isVehicleMoving(5 / 3.6)).toBe(true);
  });
});

describe('Traccar kirish nuqtasi', () => {
  const src = readFileSync(join(__dirname, 'vehicle-tracking.controller.ts'), 'utf8');
  it('sir har so‘rovda tekshiriladi va takror nuqta yozilmaydi', () => {
    expect(src).toMatch(/assertTraccarSecret\(secret\)/);
    const svc = readFileSync(join(__dirname, 'vehicle-tracking.service.ts'), 'utf8');
    expect(svc).toMatch(/\.orIgnore\(\)/);
    expect(svc).toMatch(/timingSafeEqual/);
  });
});

describe('splitRouteByDrivers', () => {
  const day0 = new Date('2026-10-21T00:00:00Z');
  const day1 = new Date('2026-10-21T23:59:59Z');
  const t = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 21, h, m));
  // Har 10 daqiqada ~1 km sharqqa (shahar tezligi).
  const route = Array.from({ length: 13 }, (_, i) => ({
    lat: 41.3,
    lng: 69.2 + i * 0.012,
    recordedAt: t(8, i * 10),
  }));

  it('mashinani kun ichida ikki haydovchi haydasa km ular orasida bo‘linadi', () => {
    const { segments, unassignedKm } = splitRouteByDrivers(
      route,
      [
        { driverId: 'bekzod', startedAt: t(7), endedAt: t(9) },
        { driverId: 'jasur', startedAt: t(9), endedAt: null },
      ],
      day0,
      day1,
    );
    expect(segments.map((s) => s.driverId)).toEqual(['bekzod', 'jasur']);
    expect(segments[0].from).toEqual(t(7));
    expect(segments[1].to).toBeNull();
    expect(segments[0].distanceKm).toBeGreaterThan(4);
    expect(segments[1].distanceKm).toBeGreaterThan(4);
    expect(unassignedKm).toBe(0);
  });

  it('hech kim belgilanmagan paytdagi yo‘l yashirilmaydi', () => {
    const { segments, unassignedKm } = splitRouteByDrivers(
      route,
      [{ driverId: 'bekzod', startedAt: t(8), endedAt: t(8, 50) }],
      day0,
      day1,
    );
    expect(segments).toHaveLength(1);
    expect(unassignedKm).toBeGreaterThan(5);
  });

  it('kechadan davom etayotgan haydash kun boshidan sanaladi', () => {
    const { segments } = splitRouteByDrivers(
      route,
      [{ driverId: 'bekzod', startedAt: new Date('2026-10-20T15:00:00Z'), endedAt: null }],
      day0,
      day1,
    );
    expect(segments[0].from).toEqual(day0);
  });
});

describe('haydovchini almashtirish', () => {
  const svc = readFileSync(join(__dirname, 'vehicle-assignment.service.ts'), 'utf8');
  it('jurnal: eski qator yopiladi, haydovchining boshqa mashinadagi qatori ham, qulf ostida', () => {
    const body = svc.slice(svc.indexOf('private async assignInTx'), svc.indexOf('private async supersedePending'));
    expect(body).toMatch(/\{ companyId, driverId, endedAt: IsNull\(\) \}/);
    expect(body).toMatch(/insert\(VehicleAssignment/);
    expect(svc.slice(svc.indexOf('private async lockVehicle'))).toMatch(/pessimistic_write/);
  });

  it('har o‘zgartirish yo‘li mashina qulfi ostida va bitta `assignInTx` dan', () => {
    for (const name of ['async take(', 'async decide(', 'async managerAssign(']) {
      const body = svc.slice(svc.indexOf(name), svc.indexOf(name) + 4000);
      expect(body).toContain('lockVehicle(');
      expect(body).toContain('assignInTx(');
    }
  });
});

describe('«Bugun qaysi mashinadasiz?»', () => {
  const base = { vehicleCount: 3, hasOpenAssignment: false, answeredOn: null, today: '2026-10-22' };
  it('mashinasi yo‘q va bugun javob bermagan haydovchidan so‘raladi', () => {
    expect(shouldAskVehicle(base)).toBe(true);
    expect(shouldAskVehicle({ ...base, answeredOn: '2026-10-21' })).toBe(true);
  });
  it('mashinasiz korxona, operator belgilagan mashina va bugungi javob (mashinasiz ham) — so‘ralmaydi', () => {
    expect(shouldAskVehicle({ ...base, vehicleCount: 0 })).toBe(false);
    expect(shouldAskVehicle({ ...base, hasOpenAssignment: true })).toBe(false);
    expect(shouldAskVehicle({ ...base, answeredOn: '2026-10-22' })).toBe(false);
  });
  it('taklif — oxirgi haydagan mashina; yolg‘iz mashina o‘zi taklif qilinadi', () => {
    expect(suggestVehicleId({ vehicleId: 'b' }, ['a', 'b'])).toBe('b');
    expect(suggestVehicleId({ vehicleId: 'deleted' }, ['a', 'b'])).toBeNull();
    expect(suggestVehicleId(null, ['a'])).toBe('a');
  });
});

describe('bitta haydovchi — bitta joy manbai', () => {
  const now = new Date('2026-10-22T10:00:00Z');
  const ago = (min: number) => new Date(now.getTime() - min * 60_000);
  it('ishlayotgan trackerli mashinada telefon jim', () => {
    expect(vehicleCoversDriver({ trackerId: '9172231112', lastFixAt: ago(2) }, now)).toBe(true);
  });
  it('mashinasiz, trackersiz yoki tracker 15 daqiqadan beri jim — telefon zaxira', () => {
    expect(vehicleCoversDriver(null, now)).toBe(false);
    expect(vehicleCoversDriver({ trackerId: null, lastFixAt: null }, now)).toBe(false);
    expect(vehicleCoversDriver({ trackerId: '9172231112', lastFixAt: null }, now)).toBe(false);
    expect(vehicleCoversDriver({ trackerId: '9172231112', lastFixAt: ago(16) }, now)).toBe(false);
  });
  it('qaror serverda: telefon so‘roviga ham, nuqta qabuliga ham ta‘sir qiladi', () => {
    const svc = readFileSync(join(__dirname, 'driver-tracking.service.ts'), 'utf8');
    expect(svc).toMatch(/track: orders\.length > 0 && !covered/);
    expect(svc).toMatch(/coversDriver\(companyId, userId\)\) return \{ track: false, saved: 0 \}/);
  });
});

describe('parseTraccarEvent', () => {
  const ev = (type: string, alarm?: string) => ({
    device: { uniqueId: '9172231112' },
    event: { type, eventTime: at(-1), attributes: alarm ? { alarm } : {} },
    position: { latitude: 41.31, longitude: 69.28, speed: 50 },
  });
  it('quvvat uzildi, SOS, tezlik, tebranish, batareya va oflayn/onlayn o‘qiladi', () => {
    expect(parseTraccarEvent(ev('alarm', 'powerCut'), NOW)?.kind).toBe('powerCut');
    expect(parseTraccarEvent(ev('alarm', 'powerOff'), NOW)?.kind).toBe('powerCut');
    expect(parseTraccarEvent(ev('alarm', 'sos'), NOW)?.kind).toBe('sos');
    expect(parseTraccarEvent(ev('alarm', 'lowPower'), NOW)?.kind).toBe('lowBattery');
    expect(parseTraccarEvent(ev('deviceOverspeed'), NOW)?.kind).toBe('overspeed');
    expect(parseTraccarEvent(ev('deviceOffline'), NOW)?.kind).toBe('offline');
    expect(parseTraccarEvent(ev('deviceOnline'), NOW)?.kind).toBe('online');
  });
  it('bir nechta signaldan birinchi tanishi; tezlik m/s ga', () => {
    const fix = parseTraccarEvent(ev('alarm', 'tow,overspeed'), NOW)!;
    expect(fix.kind).toBe('overspeed');
    expect(fix.speed).toBe(25.7);
  });
  it('o‘t oldirish, harakat va noma‘lum signal ATAYLAB yozilmaydi', () => {
    expect(parseTraccarEvent(ev('ignitionOn'), NOW)).toBeNull();
    expect(parseTraccarEvent(ev('deviceMoving'), NOW)).toBeNull();
    expect(parseTraccarEvent(ev('alarm', 'tow'), NOW)).toBeNull();
  });
});

describe('drivingStats va findStops', () => {
  const t0 = NOW.getTime();
  const p = (min: number, kmh: number, ignition: boolean | null) => ({
    lat: 41.3,
    lng: 69.2,
    speed: kmh / 3.6,
    ignition,
    recordedAt: new Date(t0 + min * 60_000),
  });
  it('yurgan, salt turgan va dvigatel vaqti; 10 daqiqadan katta bo‘shliq sanalmaydi', () => {
    const pts = [p(0, 40, true), p(5, 40, true), p(10, 0, true), p(15, 0, true), p(20, 0, false), p(60, 0, false)];
    expect(drivingStats(pts)).toEqual({ movingMinutes: 10, idleMinutes: 10, engineMinutes: 20 });
  });
  it('ACC ulanmagan trackerda salt turish noma‘lum, «0» emas', () => {
    expect(drivingStats([p(0, 40, null), p(5, 0, null)]).idleMinutes).toBeNull();
  });
  it('to‘xtash: kamida 5 daqiqa; tracker kam yuborgan bo‘shliq ham to‘xtash ichida', () => {
    const pts = [p(0, 40, true), p(2, 0, true), p(3, 40, true), p(10, 0, false), p(55, 0, false), p(56, 30, true)];
    const stops = findStops(pts);
    expect(stops).toHaveLength(1);
    expect(stops[0]).toMatchObject({ minutes: 45, engineOn: false });
  });
});

describe('findTrips', () => {
  const t0 = NOW.getTime();
  const p = (min: number, lngStep: number, kmh: number) => ({
    lat: 41.3,
    lng: 69.2 + lngStep * 0.012,
    speed: kmh / 3.6,
    ignition: true,
    recordedAt: new Date(t0 + min * 60_000),
  });
  it('to‘xtashlar orasidagi safarlar: km va eng yuqori tezlik', () => {
    // 0–20: yuradi (~2 km), 20–50: turadi, 50–60: yana yuradi (~1 km).
    const pts = [p(0, 0, 40), p(10, 1, 60), p(20, 2, 0), p(50, 2, 0), p(55, 2, 30), p(60, 3, 30)];
    const stops = findStops(pts);
    const trips = findTrips(pts, stops);
    expect(stops).toHaveLength(1);
    expect(trips).toHaveLength(2);
    expect(trips[0].maxSpeedKmh).toBe(60);
    expect(trips[0].distanceKm).toBeGreaterThan(1.5);
  });
  it('joyida burilish (0,3 km dan kam) safar emas', () => {
    expect(findTrips([p(0, 0, 10), p(5, 0.01, 10)], [])).toEqual([]);
  });
});

describe('summarizeDayByDriver', () => {
  const day0 = new Date('2026-10-21T00:00:00Z');
  const day1 = new Date('2026-10-21T23:59:59Z');
  const t = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 21, h, m));
  // Har 5 daqiqada ~0,5 km (≈20 km/soat), ACC yoniq.
  const route = Array.from({ length: 25 }, (_, i) => ({
    lat: 41.3,
    lng: 69.2 + i * 0.006,
    speed: 20 / 3.6,
    ignition: true,
    recordedAt: t(8, i * 5),
  }));

  it('km va vaqt haydovchilar orasida bo‘linadi, belgilanmagani alohida', () => {
    const rows = summarizeDayByDriver(
      route,
      [
        { driverId: 'bekzod', startedAt: t(8), endedAt: t(9) },
        { driverId: 'jasur', startedAt: t(9, 30), endedAt: null },
      ],
      day0,
      day1,
    );
    const by = new Map(rows.map((r) => [r.driverId, r]));
    expect([...by.keys()].sort()).toEqual(['bekzod', 'jasur', null].sort());
    expect(by.get('bekzod')!.movingMinutes).toBe(60);
    expect(by.get(null)!.distanceKm).toBeGreaterThan(0);
    // Bo'laklar orasidagi sakrash hech kimga qo'shilmaydi — yig'indi butun yo'ldan oshmaydi.
    const total = rows.reduce((s, r) => s + r.movingMinutes, 0);
    expect(total).toBeLessThanOrEqual(120);
  });

  it('ACC yo‘q trackerda salt turish noma’lum (null), «0» emas', () => {
    const noAcc = route.map((p) => ({ ...p, ignition: null }));
    const [row] = summarizeDayByDriver(noAcc, [], day0, day1);
    expect(row.driverId).toBeNull();
    expect(row.idleMinutes).toBeNull();
    expect(row.engineMinutes).toBeNull();
  });

  it('nuqta yo‘q kunda qator yo‘q', () => {
    expect(summarizeDayByDriver([], [], day0, day1)).toEqual([]);
  });
});
