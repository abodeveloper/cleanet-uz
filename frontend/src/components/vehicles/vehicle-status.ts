import {
  TRACKER_CONNECT_GRACE_MS,
  minutesSince,
  vehicleMapState,
  vehicleSpeedKmh,
  type Vehicle,
} from '@/modules/driver-tracking';
import type { useTranslation } from '@/i18n';

type T = ReturnType<typeof useTranslation>['t'];

/** «2 daqiqa oldin», «3 soat oldin» — sutkadan oshsa kun bilan. */
export function agoText(t: T, minutes: number) {
  if (minutes < 1) return t('vehicles.ago.now');
  if (minutes < 60) return t('vehicles.ago.minutes', { count: minutes });
  if (minutes < 48 * 60) return t('vehicles.ago.hours', { count: Math.floor(minutes / 60) });
  return t('vehicles.ago.days', { count: Math.floor(minutes / 1440) });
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
  if (!vehicle.tracker) {
    const text = t('vehicles.state.noTracker');
    return { state: 'noTracker' as const, text, short: text, attention: false };
  }
  const state = vehicleMapState(vehicle.last, now);
  const ago = vehicle.last ? agoText(t, minutesSince(vehicle.last.recordedAt, now)) : '';
  const text =
    state === 'moving'
      ? t('vehicles.state.moving', { speed: vehicleSpeedKmh(vehicle.last!) })
      : state === 'parked'
        ? vehicle.last!.ignition
          ? t('vehicles.state.idling', { ago })
          : t('vehicles.state.parked', { ago })
        : state === 'lost'
          ? t('vehicles.state.lost', { ago })
          : state === 'offline'
            ? t('vehicles.state.offline', { ago })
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
  return {
    state,
    text,
    /** Ro'yxat uchun — vaqt va tezlik qatorning o'ng tomonida alohida turadi. */
    short: t(`vehicles.short.${shortKey}`),
    attention: state === 'lost' || state === 'offline' || connectOverdue || Boolean(vehicle.phoneFallback),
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
