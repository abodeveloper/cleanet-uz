/** Taqsimlash — backend `dispatch-rules.ts` bilan bir xil kodlar. */
export const DISPATCH_MODES = ['manual', 'suggest', 'auto'] as const;
export type DispatchMode = (typeof DISPATCH_MODES)[number];

export interface DispatchRules {
  mode: DispatchMode;
  /** Bundan oldin buyurtma berilmaydi (`HH:MM`). */
  offersFrom: string;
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

/** Mijozga borildi, lekin ish bo'lmadi (`dispatch-rules.ts` bilan bir xil). */
export const VISIT_FAILED_REASONS = ['no_answer', 'not_home', 'other'] as const;
export type VisitFailedReason = (typeof VISIT_FAILED_REASONS)[number];

export type DriverSkipReason =
  | 'off'
  | 'not_started'
  | 'declined'
  | 'pickup_full'
  | 'trip_full'
  | 'van_full'
  | 'last_orders'
  | 'shift_end'
  | 'returning'
  | 'not_ready';

export type DispatchBlock =
  | 'no_driver'
  | 'no_location'
  | 'late'
  | 'busy'
  | 'near_deadline'
  | 'off_hours'
  | 'after_hours'
  | 'no_route';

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
  /** Yo'l xizmati javob bermadi — masofa taxminiy («≈»). */
  approx?: boolean;
  current: boolean;
  best: boolean;
  /** Olib kelish: yetkazish yo‘liga yaqin (±N daqiqa). */
  onRoute?: boolean;
  /**
   * Soft limmit: olib kelishda oldinda N, yetkazishda safarga M (yoki
   * sexda yuklanmagan partiya) — dispetcher baribir biriktirishi mumkin.
   */
  atLimit?: boolean;
}

export interface DriverSuggestions {
  hasLocation: boolean;
  /** Bugungi reysga kirmaydi (ertangi) — yo'l hisoblanmagan. */
  laterDay?: boolean;
  /** Kelishilgan vaqt o'tib ketgan — kimga berilsa ham kechikadi. */
  overdue?: boolean;
  options: DriverSuggestion[];
}

/** «Tavsiya bo'yicha berish» rejasidagi bitta buyurtma. */
export interface DispatchPlanRow {
  orderId: string;
  orderNumber: number;
  customerName: string | null;
  leg: DispatchLeg;
  driver: {
    id: string;
    name: string;
    extraMinutes: number | null;
    extraKm: number | null;
    open: number;
    approx: boolean;
  } | null;
  /** Haydovchi topilmadi — nega. */
  block: DispatchBlock | null;
}

/** Server bitta so'rovda shuncha buyurtmani hisoblaydi. */
export const DISPATCH_PLAN_MAX = 30;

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
  /** «Oxirgi buyurtmalar» bosilgan payt. */
  lastOrdersAt: string | null;
  /** Vaqti yaqin vaqtdan tashqari ish — tugmalar ish kunisiz ham ochiq. */
  offHoursWork: { orderNumber: number; when: string | null } | null;
  /** Hali buyurtma berilmayotgan bo'lsa — qachondan (`HH:MM`). */
  offersFrom: string | null;
  /** Borish vaqti (`HH:MM`). */
  visitStart: string;
  visitEnd: string;
  /** Mashinada qolgan gilamlar; `overnight` — kechadan beri. */
  vanOrders: { orderNumber: number; phase: DispatchLeg; overnight: boolean }[];
  /** Jadvalli (oylik/kunlik) haydovchining ish tugashi; erkinda `null`. */
  shiftEnd: string | null;
  /** Tugma qachondan ochiq; `null` — istalgan payt. */
  lastOrdersFrom: string | null;
  doneToday: number;
  openOrders: number;
  /** «Ishga keldim» bosilgan, ketish yozilmagan. */
  checkedIn: boolean;
  /** Davomat yoqilgan — web ish kunini davomat («Ishga keldim») orqali boshlaydi. */
  attendance: boolean;
  dispatchMode: DispatchMode;
};
