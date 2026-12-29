import type { Vehicle } from '../types';
import { minutesSince } from './driver-freshness';
import { tashkentHm } from './vehicle-pick';
import { TRACKER_CONNECT_GRACE_MS, vehicleMapState, vehicleSpeedKmh } from './vehicle-state';

/**
 * Tarjima funksiyasi — web va mobil `t` si shu shaklda. Fayl UI va i18n
 * do'konini import qilmaydi: mobil ham aynan shu holat matnini ishlatadi.
 */
type T = (key: string, params?: Record<string, string | number>) => string;

/** «2 daqiqa oldin», «3 soat oldin» — sutkadan oshsa kun bilan. */
export function agoText(t: T, minutes: number) {
  if (minutes < 1) return t('vehicles.ago.now');
  if (minutes < 60) return t('vehicles.ago.minutes', { count: minutes });
  if (minutes < 48 * 60) return t('vehicles.ago.hours', { count: Math.floor(minutes / 60) });
  return t('vehicles.ago.days', { count: Math.floor(minutes / 1440) });
}

/**
 * Holat qachondan — «2 soatdan beri». Signal yoshi (`agoText`) emas:
 * to'xtab turgan mashina ham har daqiqa nuqta yuboradi.
 */
export function sinceText(t: T, minutes: number) {
  if (minutes < 1) return t('vehicles.since.now');
  if (minutes < 60) return t('vehicles.since.minutes', { count: minutes });
  if (minutes < 48 * 60) return t('vehicles.since.hours', { count: Math.floor(minutes / 60) });
  return t('vehicles.since.days', { count: Math.floor(minutes / 1440) });
}

/**
 * Ro'yxat qatori: «20:55 dan beri · 18 daqiqa» — mashina sahifasidagi
 * Voqealar («20:55–21:13 · 18 daqiqa») bilan bir xil o'qilsin. Yolg'iz
 * «2 daqiqadan beri» nimaning vaqti ekanini aytmasdi. Sutkadan oshsa —
 * soat ma'nosiz (qaysi kunniki?), faqat «2 kundan beri».
 */
export function sinceAtText(t: T, at: string, now: number) {
  const minutes = minutesSince(at, now);
  if (minutes < 1) return t('vehicles.since.now');
  if (minutes >= 24 * 60) return sinceText(t, minutes);
  return t('vehicles.sinceAt', { time: tashkentHm(at), duration: vehicleDurationText(t, minutes) });
}

/**
 * Mashina hozir nima qilyapti — BITTA jumla (ro'yxat, xarita va sahifa
 * bir xil gapirsin). `attention` — rahbar e'tibor berishi kerak.
 *
 * Trackersiz mashina — ODDIY holat (`noTracker`), diqqat EMAS: korxona
 * mashinani hisob uchun qo'shgan, trackerni keyin o'rnatishi yoki umuman
 * o'rnatmasligi mumkin. «Ulanmoqda» (tracker bor, signal hali yo'q) ham
 * birinchi sutkada normal — undan keyin diqqat.
 */
export function vehicleStatus(t: T, vehicle: Vehicle, now: number) {
  // Haydovchi yozgan nosozlik trackerdan qat'i nazar e'tibor talab qiladi.
  const fault = vehicle.faults?.[0] ?? null;
  if (!vehicle.tracker) {
    const text = t('vehicles.state.noTracker');
    return { state: 'noTracker' as const, text, short: text, attention: Boolean(fault) };
  }
  const state = vehicleMapState(vehicle.last, now);
  const signalAgo = vehicle.last
    ? agoText(t, minutesSince(vehicle.last.recordedAt, now))
    : '';
  // Holat boshlanishi — FAQAT server `motionSince`. Oxirgi GPS ga tushmasin:
  // to'xtab turgan mashina ham yangi nuqta yuboradi va «hozir» chiqardi.
  const motionAt = vehicle.motionSince ?? null;
  const stateSince = motionAt
    ? sinceText(t, minutesSince(motionAt, now))
    : '';
  const text =
    state === 'moving'
      ? t('vehicles.state.moving', { speed: vehicleSpeedKmh(vehicle.last!) })
      : state === 'parked'
        ? vehicle.last!.ignition
          ? t('vehicles.state.idling', { since: stateSince })
          : t('vehicles.state.parked', { since: stateSince })
        : state === 'lost'
          ? t('vehicles.state.lost', { ago: signalAgo })
          : state === 'offline'
            ? t('vehicles.state.offline', { ago: signalAgo })
            : t('vehicles.state.none');
  // Tracker jim, joy haydovchi telefonidan (zaxira) — ro'yxatda shuni aytamiz.
  const shortKey = vehicle.phoneFallback
    ? 'viaPhone'
    : state === 'parked' && vehicle.last!.ignition
      ? 'idling'
      : state;
  const connectOverdue =
    state === 'none' &&
    now - new Date(vehicle.tracker.installedAt).getTime() > TRACKER_CONNECT_GRACE_MS;
  // Ro'yxat ostidagi qator: yurish/to'xtash — holat muddati; signal yo'q —
  // oxirgi xabar yoshi (u yerda «beri» emas, «oldin»).
  const detail =
    state === 'moving' || state === 'parked'
      ? motionAt
        ? sinceAtText(t, motionAt, now)
        : ''
      : state === 'lost' || state === 'offline'
        ? signalAgo
        : '';
  return {
    state,
    text,
    /** Ro'yxat uchun — vaqt va tezlik qatorning o'ng tomonida alohida turadi. */
    short: t(`vehicles.short.${shortKey}`),
    detail,
    attention: Boolean(fault) || state === 'lost' || state === 'offline' || connectOverdue || Boolean(vehicle.phoneFallback),
  };
}

/** Sahifadagi ko'rsatkich kartalari bilan tanlanadi (`VehiclesPage`). */
export type VehicleFilter = 'all' | 'moving' | 'parked' | 'attention';

/** Filtr bo'yicha mos keladimi — kartalardagi son ham AYNAN shu qoida bilan. */
export function matchesVehicleFilter(
  filter: VehicleFilter,
  s: { state: string; attention: boolean },
): boolean {
  if (filter === 'all') return true;
  return filter === 'attention' ? s.attention : s.state === filter;
}

/** «1 240,5 km» — o'nlik vergul bilan, mingliklar bo'shliq bilan. */
export function kmText(km: number): string {
  return `${km.toLocaleString('ru-RU')} km`;
}

/**
 * «1 soat 35 daqiqa», «12 daqiqa». `coarse` — oy miqyosi: 10 soatdan oshsa
 * butun soatgacha (daqiqa shovqin). `null` — noma'lum (ACC ulanmagan): «—».
 */
export function vehicleDurationText(t: T, minutes: number | null, coarse = false): string {
  if (minutes == null) return '—';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes - h * 60);
  if (h > 0 && (m === 0 || (coarse && h >= 10))) {
    return t('vehicles.duration.h', { h: Math.round(minutes / 60) });
  }
  return h > 0 ? t('vehicles.duration.hm', { h, m }) : t('vehicles.duration.m', { m });
}
