import {
  canDecideRequest,
  closesAtDayEnd,
  managerAssignBlock,
  pickDecision,
  presenceCheck,
  requestApprovers,
} from './vehicle-assignment-rules';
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
