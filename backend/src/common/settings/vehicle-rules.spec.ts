import {
  DEFAULT_VEHICLE_RULES,
  isWithinVehicleHours,
  judgeVehicleFix,
  resolveVehicleRules,
  tashkentMinuteOfDay,
} from './vehicle-rules';

const on = resolveVehicleRules({
  afterHours: { enabled: true, from: '07:00', to: '21:00' },
  speedLimit: { enabled: true, kmh: 80 },
});
/** Toshkent vaqti `HH:MM` → UTC sana. */
const tash = (hhmm: string) => new Date(`2026-10-22T${hhmm}:00+05:00`);
const kmh = (v: number) => v / 3.6;

describe('vehicle-rules', () => {
  it('standart — ikkalasi ham o‘chiq (bugungi xatti-harakat)', () => {
    expect(resolveVehicleRules(undefined)).toEqual(DEFAULT_VEHICLE_RULES);
    expect(DEFAULT_VEHICLE_RULES.afterHours.enabled).toBe(false);
    expect(DEFAULT_VEHICLE_RULES.speedLimit.enabled).toBe(false);
    expect(DEFAULT_VEHICLE_RULES.returnToBase.enabled).toBe(false);
  });

  it('mashina olish — standart 300 m / 30 daqiqa, 0 — joy tekshirilmaydi', () => {
    expect(DEFAULT_VEHICLE_RULES.assignment).toEqual({ presenceRadiusM: 300, requestTtlMin: 30 });
    expect(resolveVehicleRules({ assignment: { presenceRadiusM: 0, requestTtlMin: 60 } }).assignment)
      .toEqual({ presenceRadiusM: 0, requestTtlMin: 60 });
    expect(resolveVehicleRules({ assignment: { presenceRadiusM: 50, requestTtlMin: 1 } }).assignment)
      .toEqual({ presenceRadiusM: 300, requestTtlMin: 30 });
  });

  it('bazaga qaytish — soat tekshiriladi', () => {
    expect(resolveVehicleRules({ returnToBase: { enabled: true, time: '22:30' } }).returnToBase)
      .toEqual({ enabled: true, time: '22:30' });
    expect(resolveVehicleRules({ returnToBase: { enabled: true, time: '9pm' } }).returnToBase)
      .toEqual({ enabled: true, time: '21:00' });
  });

  it('noto‘g‘ri qiymat defaultga qaytadi', () => {
    const r = resolveVehicleRules({
      afterHours: { enabled: 'yes', from: '25:00', to: 'x' },
      speedLimit: { enabled: true, kmh: 5 },
    });
    expect(r.afterHours).toEqual({ enabled: false, from: '07:00', to: '21:00' });
    expect(r.speedLimit).toEqual({ enabled: true, kmh: 80 });
  });

  it('ish vaqti — oddiy va tungi oraliq', () => {
    expect(isWithinVehicleHours(8 * 60, '07:00', '21:00')).toBe(true);
    expect(isWithinVehicleHours(22 * 60, '07:00', '21:00')).toBe(false);
    expect(isWithinVehicleHours(23 * 60, '20:00', '06:00')).toBe(true);
    expect(isWithinVehicleHours(3 * 60, '20:00', '06:00')).toBe(true);
    expect(isWithinVehicleHours(12 * 60, '20:00', '06:00')).toBe(false);
  });

  it('Toshkent daqiqasi UTC dan +5', () => {
    expect(tashkentMinuteOfDay(tash('23:30'))).toBe(23 * 60 + 30);
  });

  it('tezlik chegarasi — faqat oshganda', () => {
    expect(judgeVehicleFix(on, { speed: kmh(95), recordedAt: tash('10:00') }).overspeedKmh).toBe(95);
    expect(judgeVehicleFix(on, { speed: kmh(80), recordedAt: tash('10:00') }).overspeedKmh).toBeNull();
    expect(
      judgeVehicleFix(DEFAULT_VEHICLE_RULES, { speed: kmh(150), recordedAt: tash('10:00') }).overspeedKmh,
    ).toBeNull();
  });

  it('ish vaqtidan tashqari — faqat YURGANDA', () => {
    expect(judgeVehicleFix(on, { speed: kmh(40), recordedAt: tash('23:00') }).afterHours).toBe(true);
    // To'xtab turgan mashina tunda — normal.
    expect(judgeVehicleFix(on, { speed: kmh(2), recordedAt: tash('23:00') }).afterHours).toBe(false);
    expect(judgeVehicleFix(on, { speed: kmh(40), recordedAt: tash('12:00') }).afterHours).toBe(false);
    expect(
      judgeVehicleFix(DEFAULT_VEHICLE_RULES, { speed: kmh(40), recordedAt: tash('23:00') }).afterHours,
    ).toBe(false);
  });
});
