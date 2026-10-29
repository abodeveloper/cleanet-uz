/**
 * Haydovchi SAFARI — web va mobil ulashadi (UI import qilinmaydi).
 * Server qoidasi: `backend/src/modules/orders/trip-rules.ts`. Safar o'zi
 * boshlanadi (birinchi «Yo'ldaman»), haydovchi faqat TO'XTASH (sabab +
 * taxminiy vaqt) va SEXGA QAYTISH («Mashina to'ldi») ni aytadi.
 */
export const TRIP_PAUSE_REASONS = ['fuel', 'lunch', 'repair', 'other'] as const;
export type TripPauseReason = (typeof TRIP_PAUSE_REASONS)[number];

/** Sexga qaytish sababi (server `TRIP_RETURN_REASONS` bilan bir xil). */
export const TRIP_RETURN_REASONS = ['full', 'day_end', 'other'] as const;
export type TripReturnReason = (typeof TRIP_RETURN_REASONS)[number];

/** Tez tanlov — daqiqa (server 5–180 ga qisadi). */
export const TRIP_PAUSE_MINUTES = [10, 15, 30, 60] as const;

/**
 * «Bugungi reys» tartibi — server `DRIVER_ROUTE_MODES` bilan bir xil:
 * avval yetkazish (odatiy) / aralash / avval olib kelish.
 */
export const DRIVER_ROUTE_MODES = ['delivery_first', 'mixed', 'pickup_first'] as const;
export type DriverRouteMode = (typeof DRIVER_ROUTE_MODES)[number];

/** Reysdagi manzil kaliti — `pickup:<id>` / `delivery:<id>` (server bilan bir xil). */
export function routeStopKey(phase: 'pickup' | 'delivery', orderId: string): string {
  return `${phase}:${orderId}`;
}

export interface DriverRouteState {
  mode: DriverRouteMode;
  /** Haydovchi o'zi surgan — tizim navbatni o'zicha qayta tartiblamaydi. */
  manual: boolean;
  order: string[];
}

export type TripMode = 'plan' | 'live' | 'paused' | 'returning';

export interface DriverTripView {
  mode: TripMode;
  trip: {
    startedAt: string;
    returningAt: string | null;
    /** Eski serverda yo'q. */
    returnReason?: TripReturnReason | null;
    pause: {
      reason: TripPauseReason;
      plannedMinutes: number;
      startedAt: string;
      minutesLeft: number;
    } | null;
  } | null;
}
