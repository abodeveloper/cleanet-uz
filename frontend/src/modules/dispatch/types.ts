/** Taqsimlash — backend `dispatch-rules.ts` bilan bir xil kodlar. */
export const DISPATCH_MODES = ['manual', 'suggest', 'auto'] as const;
export type DispatchMode = (typeof DISPATCH_MODES)[number];

export interface DispatchRules {
  mode: DispatchMode;
  from: string;
  to: string;
  /** Olib kelish: tizim haydovchiga OLDINDA ko'pi bilan shuncha beradi. */
  pickupAhead: number;
  /** Yetkazish: bir safarga (sexdan bir yuklash) ko'pi bilan shuncha. */
  deliveryPerTrip: number;
}

export const DISPATCH_PICKUP_AHEAD_LIMIT = 20;
export const DISPATCH_DELIVERY_PER_TRIP_LIMIT = 30;

export type AssignSource = 'manual' | 'auto' | 'claim';
export type DispatchLeg = 'pickup' | 'delivery';

export const DRIVER_RETURN_REASONS = ['van_full', 'no_time', 'far', 'customer_time', 'other'] as const;
export type DriverReturnReason = (typeof DRIVER_RETURN_REASONS)[number];

export type DriverSkipReason =
  | 'off'
  | 'not_started'
  | 'declined'
  | 'pickup_full'
  | 'trip_full'
  | 'van_full'
  | 'returning'
  | 'not_ready';

export type DispatchBlock = 'no_driver' | 'no_location' | 'late' | 'busy' | 'near_deadline';

export interface DriverSuggestion {
  driverId: string;
  name: string;
  avatarUrl: string | null;
  presence: 'working' | 'left' | 'off';
  skip: DriverSkipReason | null;
  open: number;
  extraMinutes: number | null;
  extraKm: number | null;
  newLate: number;
  newLateMinutes: number;
  current: boolean;
  best: boolean;
}

export interface DriverSuggestions {
  hasLocation: boolean;
  /** Bugungi reysga kirmaydi (ertangi) — yo'l hisoblanmagan. */
  laterDay?: boolean;
  /** Kelishilgan vaqt o'tib ketgan — kimga berilsa ham kechikadi. */
  overdue?: boolean;
  options: DriverSuggestion[];
}

export interface OrderTransfer {
  id: string;
  orderId: string;
  orderNumber: number;
  leg: DispatchLeg;
  customerName: string | null;
  address: string | null;
  fromName: string;
  toName: string;
  note: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface MyTransfers {
  incoming: OrderTransfer[];
  outgoing: OrderTransfer[];
}

/** Haydovchining bugungi ish kuni (`GET /dispatch/duty/me`). */
export type DriverDuty = {
  startedAt: string | null;
  endedAt: string | null;
  /** Davomat yoqilgan — web ish kunini davomat («Ishga keldim») orqali boshlaydi. */
  attendance: boolean;
  dispatchMode: DispatchMode;
};
