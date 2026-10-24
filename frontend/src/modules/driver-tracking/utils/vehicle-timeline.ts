import type { Vehicle, VehicleDayHistory, VehicleEventKind } from '../types';

type EngineCommand = NonNullable<VehicleDayHistory['engineCommands']>[number];

/**
 * Mashina xaritada QAYERDA turadi: tracker nuqtasi, u jim qolgan bo'lsa —
 * haydovchi telefonidagi zaxira nuqta (`viaPhone`). Ro'yxat, ikkala xarita
 * va panel bitta qoidadan o'qisin.
 */
export function vehiclePosition(
  v: Pick<Vehicle, 'last' | 'phoneFallback'>,
): { lat: number; lng: number; recordedAt: string; viaPhone: boolean } | null {
  if (v.phoneFallback) return { ...v.phoneFallback, viaPhone: true };
  if (v.last) return { lat: v.last.lat, lng: v.last.lng, recordedAt: v.last.recordedAt, viaPhone: false };
  return null;
}

export type TimelineItem =
  | { kind: 'trip'; at: string; to: string; distanceKm: number; maxSpeedKmh: number }
  | { kind: 'stop'; at: string; to: string; minutes: number; engineOn: boolean; lat: number; lng: number }
  | { kind: 'event'; at: string; event: VehicleEventKind; lat: number | null; lng: number | null }
  | ({ kind: 'engine' } & EngineCommand);

/** Rahbar e'tibor berishi kerak bo'lgan hodisa (xronologiyada sariq). */
export const ALERT_EVENTS: ReadonlySet<VehicleEventKind> = new Set([
  'powerCut',
  'sos',
  'overspeed',
  'lowBattery',
  'afterHours',
]);

/**
 * Kun xronologiyasi — safar, to'xtash, hodisa va dvigatel buyrug'i BITTA vaqt chizig'ida,
 * vaqt bo'yicha. Onlayn bo'ldi (`online`) ATAYLAB tashlanadi: u faqat
 * oflaynning yopilishi, alohida qator shovqin bo'lardi.
 */
export function buildTimeline(
  day: Pick<VehicleDayHistory, 'trips' | 'stops' | 'events' | 'engineCommands'>,
): TimelineItem[] {
  const items: TimelineItem[] = [
    ...day.trips.map((t) => ({
      kind: 'trip' as const,
      at: t.from,
      to: t.to,
      distanceKm: t.distanceKm,
      maxSpeedKmh: t.maxSpeedKmh,
    })),
    ...day.stops.map((s) => ({
      kind: 'stop' as const,
      at: s.from,
      to: s.to,
      minutes: s.minutes,
      engineOn: s.engineOn,
      lat: s.lat,
      lng: s.lng,
    })),
    ...day.events
      .filter((e) => e.kind !== 'online')
      .map((e) => ({ kind: 'event' as const, at: e.at, event: e.kind, lat: e.lat, lng: e.lng })),
    // Dvigatel buyruqlari — kim, nega va natija (yiqilgani ham: urinish izi).
    ...(day.engineCommands ?? []).map((c) => ({ kind: 'engine' as const, ...c })),
  ];
  return items.sort((a, b) => a.at.localeCompare(b.at));
}

/** «1 soat 25 daqiqa» uchun: soat va daqiqaga bo'ladi. */
export function splitMinutes(total: number): { hours: number; minutes: number } {
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** Yo'l nuqtalari 30 kun saqlanadi — kun tanlovi undan oldinga varaqlanmaydi. */
export const VEHICLE_HISTORY_DAYS = 30;

/** `YYYY-MM-DD` + n kun (kalendar, mintaqasiz). */
export function shiftDay(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
