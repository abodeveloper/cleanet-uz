import {
  canDecideRequest,
  closesAtDayEnd,
  leaveBlock,
  managerAssignBlock,
  pickDecision,
  presenceCheck,
  releasedAway,
  requestApprovers,
  trackerIsStale,
} from './vehicle-assignment-rules';
import { readFileSync } from 'fs';
import { join } from 'path';
import { plateText } from './vehicle-notifier.service';

const car = { lat: 41.3, lng: 69.25 };
/** Shimolga `m` metr. */
const north = (m: number, accuracy: number | null = 10) => ({
  lat: car.lat + m / 111_000,
  lng: car.lng,
  accuracy,
});

describe('presenceCheck', () => {
  it('yonida — ok, uzoqda — far (masofa bilan)', () => {
    expect(
      presenceCheck({ radiusM: 300, vehicle: car, driver: north(120) }).status,
    ).toBe('ok');
    const far = presenceCheck({
      radiusM: 300,
      vehicle: car,
      driver: north(2300),
    });
    expect(far.status).toBe('far');
    expect(far.distanceM).toBeGreaterThan(2200);
  });

  it('telefon xatoligi ko‘pi bilan 100 m foydasiga', () => {
    expect(
      presenceCheck({ radiusM: 300, vehicle: car, driver: north(380, 90) })
        .status,
    ).toBe('ok');
    expect(
      presenceCheck({ radiusM: 300, vehicle: car, driver: north(450, 180) })
        .status,
    ).toBe('far');
  });

  it('joy yo‘q yoki juda noaniq — unknown', () => {
    expect(
      presenceCheck({ radiusM: 300, vehicle: car, driver: null }).status,
    ).toBe('unknown');
    expect(
      presenceCheck({ radiusM: 300, vehicle: car, driver: north(10, 850) })
        .status,
    ).toBe('unknown');
  });

  it('o‘chirilgan sozlama yoki trackersiz mashina — tekshirilmaydi', () => {
    expect(
      presenceCheck({ radiusM: 0, vehicle: car, driver: null }).status,
    ).toBe('skipped');
    expect(
      presenceCheck({ radiusM: 300, vehicle: null, driver: null }).status,
    ).toBe('skipped');
  });
});

describe('pickDecision', () => {
  const base = {
    requesterId: 'a',
    holderId: null,
    defaultDriverId: null,
    presence: 'ok' as const,
  };
  it('bo‘sh, o‘zini yoki doimiy mashinasi, yonida — oladi', () => {
    expect(pickDecision(base)).toEqual({ take: true });
    expect(pickDecision({ ...base, defaultDriverId: 'a' })).toEqual({
      take: true,
    });
    expect(pickDecision({ ...base, presence: 'skipped' })).toEqual({
      take: true,
    });
  });

  it('band → begona → joy (eng muhim sabab birinchi)', () => {
    expect(
      pickDecision({
        ...base,
        holderId: 'b',
        defaultDriverId: 'c',
        presence: 'far',
      }),
    ).toEqual({ take: false, block: 'occupied' });
    expect(
      pickDecision({ ...base, defaultDriverId: 'c', presence: 'far' }),
    ).toEqual({ take: false, block: 'foreign' });
    expect(pickDecision({ ...base, presence: 'far' })).toEqual({
      take: false,
      block: 'far',
    });
    expect(pickDecision({ ...base, presence: 'unknown' })).toEqual({
      take: false,
      block: 'noLocation',
    });
  });
});

describe('so‘rov qarori', () => {
  it('tasdiqlovchilar — hozirgi va doimiy haydovchi + rahbarlar, so‘ragan emas', () => {
    expect(
      requestApprovers({
        requesterId: 'a',
        holderId: 'b',
        defaultDriverId: 'c',
        managerIds: ['m', 'a', 'b'],
      }),
    ).toEqual({ doers: ['b', 'c'], managers: ['m'] });
  });

  it('qaror huquqi qaror paytida', () => {
    const r = { requesterId: 'a', holderId: 'b', defaultDriverId: null };
    expect(canDecideRequest({ ...r, userId: 'b', isManager: false })).toBe(
      true,
    );
    expect(canDecideRequest({ ...r, userId: 'x', isManager: false })).toBe(
      false,
    );
    expect(canDecideRequest({ ...r, userId: 'm', isManager: true })).toBe(true);
    expect(canDecideRequest({ ...r, userId: 'a', isManager: true })).toBe(
      false,
    );
  });
});

describe('rahbar almashtirishi', () => {
  it('sabab majburiy, yo‘ldagi buyurtma — alohida tasdiq', () => {
    expect(
      managerAssignBlock({
        reason: ' ',
        displacedRoadOrders: 0,
        confirmRoadOrders: false,
      }),
    ).toBe('reason');
    expect(
      managerAssignBlock({
        reason: 'Kasal',
        displacedRoadOrders: 2,
        confirmRoadOrders: false,
      }),
    ).toBe('roadOrders');
    expect(
      managerAssignBlock({
        reason: 'Kasal',
        displacedRoadOrders: 2,
        confirmRoadOrders: true,
      }),
    ).toBeNull();
  });
});

it('kechasi haydovchida qoladigan mashina kun oxirida yopilmaydi', () => {
  expect(closesAtDayEnd({ keepsOvernight: true })).toBe(false);
  expect(closesAtDayEnd({ keepsOvernight: false })).toBe(true);
});

describe('xabardagi davlat raqami', () => {
  it('ekrandagi `formatPlate` bilan bir xil bo‘linadi', () => {
    expect(plateText('85A141AA')).toBe('85 A 141 AA');
    expect(plateText('01123abc')).toBe('01 123 ABC');
    expect(plateText('D0123')).toBe('D0123');
  });
});

describe('jim tracker — eski nuqta isbot emas', () => {
  const now = new Date('2026-10-26T08:00:00Z');
  const ago = (min: number) => new Date(now.getTime() - min * 60_000);
  it('onlayn tracker turgan mashinada kam yuboradi — eskirgan EMAS', () => {
    expect(
      trackerIsStale({ offlineSince: null, lastMessageAt: ago(20), lastFixAt: ago(600) }, now),
    ).toBe(false);
  });
  it('30 daqiqadan ortiq oflayn yoki 3 soat jim — eskirgan', () => {
    expect(
      trackerIsStale({ offlineSince: ago(45), lastMessageAt: ago(50), lastFixAt: ago(50) }, now),
    ).toBe(true);
    expect(
      trackerIsStale({ offlineSince: ago(10), lastMessageAt: ago(15), lastFixAt: ago(15) }, now),
    ).toBe(false);
    expect(
      trackerIsStale({ offlineSince: null, lastMessageAt: ago(200), lastFixAt: ago(200) }, now),
    ).toBe(true);
  });
  it('eskirgan tracker yonida turgan odam ham o‘zi ololmaydi — so‘rov', () => {
    const p = presenceCheck({
      radiusM: 300,
      vehicle: { ...car, stale: true },
      driver: north(20),
    });
    expect(p.status).toBe('stale');
    expect(
      pickDecision({ requesterId: 'a', holderId: null, defaultDriverId: null, presence: p.status }),
    ).toEqual({ take: false, block: 'trackerStale' });
  });
});

describe('mashinani qoldirib ketish', () => {
  it('yo‘ldagi buyurtma bilan topshirib / almashtirib bo‘lmaydi', () => {
    expect(leaveBlock({ holdsVehicle: true, roadOrders: 2 })).toBe('roadOrders');
    expect(leaveBlock({ holdsVehicle: true, roadOrders: 0 })).toBeNull();
    expect(leaveBlock({ holdsVehicle: false, roadOrders: 3 })).toBeNull();
  });
  it('bazadan tashqarida topshirish — signal; kechasi uyda qoladigan mashina va noma’lum joy — yo‘q', () => {
    expect(releasedAway({ awayM: 2400, keepsOvernight: false })).toBe(true);
    expect(releasedAway({ awayM: 0, keepsOvernight: false })).toBe(false);
    expect(releasedAway({ awayM: 2400, keepsOvernight: true })).toBe(false);
    expect(releasedAway({ awayM: null, keepsOvernight: false })).toBe(false);
  });
  it('servis: har yo‘l to‘siqni tekshiradi va izni yozadi', () => {
    const svc = readFileSync(join(__dirname, 'vehicle-assignment.service.ts'), 'utf8');
    const body = (name: string) => svc.slice(svc.indexOf(name), svc.indexOf(name) + 2500);
    for (const name of ['async take(', 'async request(']) {
      expect(body(name)).toContain('leaveCheck(');
    }
    expect(body('async release(')).toMatch(/leaveBlock\(/);
    expect(body('async release(')).toContain('shiftEnd(');
    expect(body('async take(')).toContain('closeOwnShift(');
    expect(body('async take(')).toMatch(/check: presence/);
    expect(body('async decide(').length).toBeGreaterThan(0);
    expect(svc).toMatch(/check: \{ status: req\.presence, distanceM: req\.distanceM \}/);
  });
});
