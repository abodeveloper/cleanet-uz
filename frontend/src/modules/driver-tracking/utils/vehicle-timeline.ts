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
  | {
      kind: 'event';
      at: string;
      event: VehicleEventKind;
      lat: number | null;
      lng: number | null;
      /** Hudud hodisasida — hudud nomi (`vehicles.event.zoneEnter` → `{{zone}}`). */
      detail?: string | null;
      /** Hodisa paytidagi tezlik, m/s (tezlik oshganda — qancha). */
      speed?: number | null;
    }
  | ({ kind: 'engine' } & EngineCommand);

/** Hudud hodisasi — signal emas, xaritada «!» belgisi bilan chizilmaydi. */
export const ZONE_EVENTS: ReadonlySet<VehicleEventKind> = new Set(['zoneEnter', 'zoneExit']);

/** Rahbar e'tibor berishi kerak bo'lgan hodisa (xronologiyada sariq). */
export const ALERT_EVENTS: ReadonlySet<VehicleEventKind> = new Set([
  'powerCut',
  'sos',
  'overspeed',
  'lowBattery',
  'afterHours',
]);

/**
 * Kun voqealari — safar, to'xtash, hodisa va dvigatel buyrug'i BITTA vaqt chizig'ida,
 * vaqt bo'yicha, ENG YANGISI birinchi. Onlayn bo'ldi (`online`) ATAYLAB tashlanadi: u faqat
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
      .map((e) => ({
        kind: 'event' as const,
        at: e.at,
        event: e.kind,
        lat: e.lat,
        lng: e.lng,
        detail: e.detail ?? null,
        speed: e.speed ?? null,
      })),
    // Dvigatel buyruqlari — kim, nega va natija (yiqilgani ham: urinish izi).
    ...(day.engineCommands ?? []).map((c) => ({ kind: 'engine' as const, ...c })),
  ];
  // ENG YANGISI TEPADA: sahifani «hozir nima bo'lyapti?» deb ochishadi —
  // oxirgi voqea pastda qolib, uni har safar aylantirib izlash kerak edi.
  return items.sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * Harakatsiz kun — to'rtta «0 km · 0 daqiqa · — · —» katagi o'rniga bitta
 * jumla chiqadi (web va mobil). Ular xuddi shu gapni raqam bilan takrorlardi.
 */
export function isIdleDay(
  history: Pick<VehicleDayHistory, 'distanceKm' | 'stats' | 'trips'> | undefined,
): boolean {
  return Boolean(history) && history!.distanceKm === 0 && history!.stats.movingMinutes === 0 && history!.trips.length === 0;
}

/**
 * Mashinaning kundagi ISH VAQTI — birinchi safar boshidan oxirgi safar
 * oxirigacha. Tracker kechasi ham signal yuboradi, shuning uchun birinchi /
 * oxirgi NUQTA emas, HARAKAT olinadi. Safar bo'lmasa `null` (harakatsiz kun).
 * «Dvigatel ishladi» kartasi o'rnida: u yurgan + yoniq turgan vaqt
 * yig'indisi edi va «Dvigatel yoniq turdi» bilan farqi tushunilmasdi.
 */
export function dayWorkSpan(
  history: Pick<VehicleDayHistory, 'trips'> | undefined,
): { from: string; to: string } | null {
  const trips = history?.trips ?? [];
  if (trips.length === 0) return null;
  return { from: trips[0].from, to: trips[trips.length - 1].to };
}

/** Voqealar ro'yxati yig'ilganda shuncha qator ko'rinadi (web va mobil). */
export const TIMELINE_PREVIEW = 5;

/**
 * Yig'ilgan ro'yxat: eng yangi qatorlar KETMA-KET, orasida bo'shliqsiz.
 * Avval birinchi qatorlardan keyin pastdagi «muhim» qatorlar sakrab
 * qo'shilardi va vaqt uzilib, ro'yxat «aralashib ketgandek» ko'rinardi
 * (foydalanuvchi ko'rsatgan). Yashirin qolgan muhim qatorlar YO'QOLMAYDI —
 * ularning soni tugmada aytiladi (`hiddenNotableCount`).
 */
export function collapseTimeline(items: TimelineItem[], expanded: boolean): TimelineItem[] {
  if (expanded || items.length <= TIMELINE_PREVIEW + 1) return items;
  return items.slice(0, TIMELINE_PREVIEW);
}

/** Yig'ilganda ko'rinmay qolgan diqqat qatorlari (dvigatel yoniq turish, signal, buyruq). */
export function hiddenNotableCount(items: TimelineItem[], expanded: boolean): number {
  const shown = collapseTimeline(items, expanded).length;
  return items.slice(shown).filter(isNotable).length;
}

function isNotable(item: TimelineItem): boolean {
  if (item.kind === 'stop') return item.engineOn;
  if (item.kind === 'event') return ALERT_EVENTS.has(item.event);
  return item.kind === 'engine';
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

type Tr = (key: string, params?: Record<string, string | number>) => string;

/**
 * «Tezlik oshdi» hodisasi QANCHA tezlikda bo'lgani — «92 km/soat · chegara
 * 80 km/soat». Chegara hodisaga O'SHA paytda yozilgan (`detail`), hozirgi
 * sozlamadan EMAS: chegara keyin o'zgarsa «43 km/soat · chegara 70» kabi
 * bir-biriga zid yozuv chiqardi (foydalanuvchi topgan). Chegarasi
 * yozilmagan hodisada (eski yoki trackerning o'zi aytgan) — faqat tezlik.
 */
export function overspeedText(
  t: Tr,
  ev: { event: string; speed?: number | null; detail?: string | null },
): string | null {
  if (ev.event !== 'overspeed' || ev.speed == null) return null;
  const kmh = Math.round(ev.speed * 3.6);
  const limit = Number(ev.detail);
  return Number.isFinite(limit) && limit > 0
    ? t('vehicles.event.overspeedAt', { speed: kmh, limit })
    : t('vehicles.playback.kmh', { speed: kmh });
}
