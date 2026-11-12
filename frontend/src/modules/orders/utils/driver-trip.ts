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
  /** Eski serverda yo'q. «Mashina to'ldi» belgisi va sexda qolganlar soni. */
  vanFull?: boolean;
  leftAtWorkshop?: number;
  /** Sexdan olmasdan chiqilgan. */
  skippedLoad?: boolean;
  /** Hozir sexdan olinishi kerak bo'lgan buyurtmalar. */
  toLoad?: number;
  /**
   * Bugungi olib kelishlar, nuqtasi TAXMINIY yoki yo'q (`phase:orderId`).
   * Reysga vaqt bilan kirmaydi — «Bugun olib kelinadi» ro'yxati. Eski
   * serverda yo'q.
   */
  loose?: string[];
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

/**
 * Asosiy tab nomi — safar holatiga qarab. Hali yo'lda emas («reja») bilan
 * faol reysni bir xil «Bugungi reys» deb atash chalkashtirardi.
 */
export function driverRouteTabKey(
  mode: TripMode | null | undefined,
): 'tasks.driver.routeTabPlan' | 'tasks.driver.routeTab' | 'tasks.driver.routeTabNext' {
  if (mode === 'returning') return 'tasks.driver.routeTabNext';
  if (mode === 'live' || mode === 'paused') return 'tasks.driver.routeTab';
  return 'tasks.driver.routeTabPlan';
}

/**
 * Safar paneli: ochiq safar doim; bo'sh «hali boshlanmagan» faqat ish
 * kunida — aks holda «ish yo'q» yonida «safar» turib chalkashtirardi.
 */
export function shouldShowDriverTripBar(opts: {
  dutyActive: boolean;
  hasTrip: boolean;
}): boolean {
  return opts.hasTrip || opts.dutyActive;
}
