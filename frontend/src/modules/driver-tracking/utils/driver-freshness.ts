import type { LiveDriver } from '../types';

/**
 * Haydovchi xaritada QANDAY holatda — bitta qaror (web va mobil).
 *
 * Rahbarga eng muhim savol: «bu nuqtaga ishonsam bo'ladimi?». Shuning uchun
 * holat joy qanchalik YANGI ekaniga qarab beriladi, taxmin qilinmaydi:
 *  - `live`   — yo'lda va joy 3 daqiqadan yangi;
 *  - `stale`  — yo'lda, lekin joy kelmay qoldi (telefon o'chgan, ruxsat
 *               olingan, internet yo'q) — «oxirgi joy: N daqiqa oldin»;
 *  - `noSignal` — yo'lda, lekin bugun bitta ham nuqta kelmagan;
 *  - `idle`   — yo'lda emas (joy kuzatilmaydi — bu normal holat).
 */
export type DriverMapState = 'live' | 'stale' | 'noSignal' | 'idle';

export const DRIVER_LIVE_FRESH_MS = 3 * 60 * 1000;

export function driverMapState(driver: Pick<LiveDriver, 'onRoad' | 'last'>, now: number): DriverMapState {
  if (!driver.onRoad) return 'idle';
  if (!driver.last) return 'noSignal';
  const age = now - new Date(driver.last.recordedAt).getTime();
  return age <= DRIVER_LIVE_FRESH_MS ? 'live' : 'stale';
}

/** Oxirgi joy necha daqiqa oldin (butun son, kamida 0). */
export function minutesSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}

/** Holat tartibi ro'yxatda: avval e'tibor talab qiladiganlar. */
const ORDER: Record<DriverMapState, number> = { noSignal: 0, stale: 1, live: 2, idle: 3 };

export function sortDriversForMap<T extends Pick<LiveDriver, 'onRoad' | 'last' | 'fullName'>>(
  drivers: T[],
  now: number,
): T[] {
  return [...drivers].sort(
    (a, b) =>
      ORDER[driverMapState(a, now)] - ORDER[driverMapState(b, now)] ||
      a.fullName.localeCompare(b.fullName),
  );
}
