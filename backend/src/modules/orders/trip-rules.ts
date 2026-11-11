/**
 * Haydovchi SAFARI qoidalari — sof funksiyalar (test: `trip-rules.spec.ts`).
 * Safar o'zi boshlanadi (birinchi «Yo'ldaman»), to'xtash sabab + taxminiy
 * vaqt bilan, sexga qaytish — qolganlari keyingi safarga.
 */
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { ROUTE_DAY_START_MINUTES } from '../../common/utils/time-window.util';

export const TRIP_PAUSE_REASONS = ['fuel', 'lunch', 'repair', 'other'] as const;
/**
 * Sexga qaytish sababi: mashina to'ldi, ish vaqti tugadi, boshqa.
 * «Nosoz» ATAYLAB yo'q: buzilgan mashina sexga yura olmaydi, yo'lda
 * tuzatiladigani esa to'xtash («Ta'mir»). Sabab faqat dispetcher uchun.
 */
export const TRIP_RETURN_REASONS = ['full', 'day_end', 'other'] as const;

/**
 * Bugungi reys tartibi — haydovchi istalgan payt o'zi tanlaydi (eslab
 * qolinadi): odatda ertalab yetkazish, keyin olib kelish; ba'zan aralash.
 */
export const DRIVER_ROUTE_MODES = ['delivery_first', 'mixed', 'pickup_first'] as const;
export type DriverRouteMode = (typeof DRIVER_ROUTE_MODES)[number];
export const DEFAULT_DRIVER_ROUTE_MODE: DriverRouteMode = 'delivery_first';

export type TripPauseReason = (typeof TRIP_PAUSE_REASONS)[number];

/** To'xtash davomiyligi chegarasi (daqiqa) — undan uzog'i «safar» emas. */
export const TRIP_PAUSE_MIN_MINUTES = 5;
export const TRIP_PAUSE_MAX_MINUTES = 180;

/** Sexda mashinadagilarni topshirish — reys taxminida qaytishdan keyin. */
export const WORKSHOP_HANDOVER_MINUTES = 10;

export type TripMode = 'plan' | 'live' | 'paused' | 'returning';

export interface TripState {
  startedAt: Date;
  returningAt: Date | null;
  /** Sexga qaytish sababi (eski yozuvda yo'q). */
  returnReason?: string | null;
  pause: { reason: string; plannedMinutes: number; startedAt: Date } | null;
}

/**
 * Safar BUGUN ochiqmi. Kecha boshlanib yopilmagan safar (haydovchi
 * topshirishni unutdi) ochiq SANALMAYDI — ertalab reys yana «reja» bo'ladi,
 * aks holda kechagi to'xtash yoki «sexga qaytyapman» bugungi vaqtlarni surardi.
 */
export function isTripOpenToday(startedAt: Date, now: Date = new Date()): boolean {
  // Kun 04:00 da almashadi: kechasi 02:00 dagi safar kechqurungisining davomi.
  const shift = (d: Date) => businessDayKeyOf(new Date(d.getTime() - ROUTE_DAY_START_MINUTES * 60_000));
  return shift(startedAt) === shift(now);
}

export function tripMode(trip: TripState | null): TripMode {
  if (!trip) return 'plan';
  if (trip.returningAt) return 'returning';
  if (trip.pause) return 'paused';
  return 'live';
}

/**
 * To'xtashdan qolgan vaqt — reys shuncha suriladi. Rejadan oshib ketgan
 * to'xtash 0 (haydovchi hali «Davom etish» bosmagan, lekin vaqtlar hozirdan
 * hisoblanadi — kechikish o'zi ko'rinadi, taxmin cheksiz o'smaydi).
 */
export function pauseMinutesLeft(
  pause: { plannedMinutes: number; startedAt: Date } | null,
  now: Date = new Date(),
): number {
  if (!pause) return 0;
  const spent = (now.getTime() - pause.startedAt.getTime()) / 60_000;
  return Math.max(0, Math.round(pause.plannedMinutes - spent));
}

/** Haydovchi kiritgan to'xtash vaqti chegarada (5–180 daqiqa). */
export function clampPauseMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 15;
  return Math.min(TRIP_PAUSE_MAX_MINUTES, Math.max(TRIP_PAUSE_MIN_MINUTES, Math.round(minutes)));
}

/**
 * To'xtash rejadan shuncha oshsa — «to'xtashdan qaytmadi» (dispetcherga
 * signal, oddiy ogohlantirishlar qayta ishlaydi). Tushlik 60 o'rniga 70
 * daqiqa — oddiy hol, darrov signal shovqin bo'lardi.
 */
export const PAUSE_OVERRUN_GRACE_MINUTES = 15;
/** To'xtashdan keyin shuncha daqiqa o'tib harakat — haydovchi yo'lga tushdi. */
export const PAUSE_MOVE_AFTER_MINUTES = 3;
/**
 * Harakat to'xtashni shu paytdan keyingina yopadi. Rejalangan vaqt ichidagi
 * harakat — to'xtashning o'zi: haydovchi «Yoqilg'i» ni bosib, shoxobchaga
 * 3 daqiqadan uzoq haydasa to'xtash yopilib, reys vaqtlari noto'g'ri chiqardi.
 */
export function pauseMoveCheckFrom(pause: { plannedMinutes: number; startedAt: Date }): Date {
  const minutes = Math.max(PAUSE_MOVE_AFTER_MINUTES, pause.plannedMinutes);
  return new Date(pause.startedAt.getTime() + minutes * 60_000);
}
/** Harakat — shundan tez (m/s, ≈11 km/soat): piyoda va GPS «sakrashi» emas. */
export const PAUSE_MOVE_SPEED_MS = 3;
/** Uzaytirish bilan ham to'xtash shundan uzun bo'lolmaydi (daqiqa). */
export const TRIP_PAUSE_TOTAL_MAX_MINUTES = 360;

/**
 * To'xtash holati: rejada (`active` — ogohlantirishlar jim) yoki rejadan
 * oshgan (`overrun` — jimlik tugaydi, «qaytmadi» signali).
 */
export function pauseStatus(
  pause: { plannedMinutes: number; startedAt: Date },
  now: Date = new Date(),
): { status: 'active' | 'overrun'; elapsed: number } {
  const elapsed = Math.round((now.getTime() - pause.startedAt.getTime()) / 60_000);
  return {
    status: elapsed > pause.plannedMinutes + PAUSE_OVERRUN_GRACE_MINUTES ? 'overrun' : 'active',
    elapsed,
  };
}

