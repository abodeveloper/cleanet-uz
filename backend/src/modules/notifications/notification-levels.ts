import { UserRole } from '../../common/enums';

/**
 * KUZATUVCHI xabarlarining darajasi — shaxsiy sozlama shu bo'yicha.
 *
 * Bitta hodisa ko'pincha ikki auditoriyaga ketadi: ishni BAJARADIGAN xodim
 * (haydovchiga «sizga tayinlandi») va uni KUZATADIGAN rahbar/menejer/
 * operator («Haydovchi buyurtmani oldi»). Rahbarga kun bo'yi ikkinchisi
 * yog'ilib, muhim xabar ko'milib ketardi. Shuning uchun kuzatuvchi nusxasi
 * (`RoutedNotification.watch`) shu uch darajadan biriga tushadi va odam
 * har darajani o'zi uchun yoqadi/o'chiradi.
 *
 * Ro'yxatda YO'Q tur kuzatuvchida ham FILTRLANMAYDI — bu «faqat siz hal
 * qilasiz» guruhi (kechish so'rovi, pul topshirildi, kassa kamomadi,
 * xavfsizlik, obuna). Bajaruvchi nusxasi esa hech qachon filtrlanmaydi:
 * o'z vazifasi haqidagi xabarni o'chirish ishni to'xtatardi.
 */
export type WatchLevel = 'problem' | 'workshop' | 'routine';

export const WATCH_LEVELS: readonly WatchLevel[] = [
  'problem',
  'workshop',
  'routine',
];

export const WATCH_LEVEL_BY_TYPE: Readonly<Record<string, WatchLevel>> = {
  // ===== Muammo — nimadir rejadagidek ketmayapti =====
  order_item_lost: 'problem',
  order_item_not_arrived: 'problem',
  order_item_extra_arrived: 'problem',
  order_item_found: 'problem',
  order_item_cancelled: 'problem',
  loss_case_resolved: 'problem',
  loss_case_reopened: 'problem',
  returned_from_delivery: 'problem',
  returned_for_rewash: 'problem',
  on_site_rewash_requested: 'problem',
  dispatch_undone: 'problem',
  order_marked_urgent: 'problem',
  express_waiting: 'problem',
  urgent_waiting: 'problem',
  express_stuck_wash: 'problem',
  express_stuck_pack: 'problem',
  express_stuck_ready: 'problem',
  logistics_unassigned_overdue: 'problem',
  logistics_vehicle_broken: 'problem',
  logistics_vehicle_rescue: 'problem',
  logistics_absent_holds: 'problem',
  logistics_driver_overdue: 'problem',
  logistics_stuck_en_route: 'problem',
  logistics_stuck_in_van: 'problem',
  logistics_stuck_handover: 'problem',
  logistics_signal_lost: 'problem',
  logistics_missing_coords: 'problem',
  logistics_pause_overrun: 'problem',
  logistics_visit_mismatch: 'problem',
  logistics_visit_failed: 'problem',
  urgent_stuck_wash: 'problem',
  urgent_stuck_pack: 'problem',
  urgent_stuck_ready: 'problem',
  promise_deadline_overdue: 'problem',
  // Davomat: kuzatuvchi nusxasi. Joy shubhali va yuz mos kelmadi bu
  // yerda YO'Q — ular qaror talab qiladi, o'chirib bo'lmaydi.
  attendance_late: 'problem',
  attendance_early_leave: 'problem',
  attendance_absent: 'problem',
  // Mashinalar: quvvat uzilishi va ish vaqtidan tashqari harakat bu yerda
  // YO'Q — o'g'irlik/suiiste'mol belgisi, o'chirib bo'lmaydi.
  vehicle_offline: 'problem',
  vehicle_overspeed: 'problem',
  vehicle_driver_conflict: 'problem',
  vehicle_released_away: 'problem',
  // Ertalabki tahlil — ish talab qiladigan muammolar ro'yxati, lekin qaror
  // emas: rahbar uni o'zi uchun o'chira olsin.
  business_health_daily: 'problem',
  // Haftalik xulosa — o'qish uchun, qaror emas.
  business_health_weekly: 'problem',

  // ===== Sex oqimi — buyum sex ichida bir bosqichdan ikkinchisiga =====
  intake_pending: 'workshop',
  customer_dropoff_waiting: 'workshop',
  pickup_items_recorded: 'workshop',
  order_items_added: 'workshop',
  item_rewash: 'workshop',
  item_washed: 'workshop',
  item_work_ready: 'workshop',
  item_works_done: 'workshop',
  order_packaged: 'workshop',
  storage_requested: 'workshop',
  storage_confirmed: 'workshop',

  // ===== Oddiy jarayon — reja bo'yicha ketayotgan ish =====
  order_created: 'routine',
  // Botdan buyurtma so'rovi — qo'ng'iroqni operator qiladi, rahbar kuzatadi.
  bot_order_request: 'routine',
  instagram_request: 'routine',
  // Javobsiz qo'ng'iroqdan so'rov — qayta qo'ng'iroqni operator qiladi.
  missed_call_request: 'routine',
  // Mijozga javob muddati o'tdi — nazorat; rahbar o'zi uchun o'chira oladi.
  order_request_slow: 'problem',
  order_claimed: 'routine',
  pickup_driver_assigned: 'routine',
  on_site_washer_assigned: 'routine',
  on_site_completed: 'routine',
  delivery_driver_assigned: 'routine',
  delivery_rescheduled: 'routine',
  pickup_rescheduled: 'routine',
  on_site_rescheduled: 'routine',
  delivery_completed: 'routine',
  dispatch_staff_handed: 'routine',
  dispatch_driver_received: 'routine',
  dispatch_confirmed: 'routine',
  order_urgent_cleared: 'routine',
  order_type_changed: 'routine',
  promise_recalculated: 'routine',
  promise_deadline_prior: 'routine',
  promise_deadline_today: 'routine',
  pickup_reminder: 'routine',
  on_site_reminder: 'routine',
  delivery_reminder: 'routine',
  storage_retrieval_prior: 'routine',
  storage_retrieval_today: 'routine',
  payment_received: 'routine',
  order_closed: 'routine',
  debt_repaid: 'routine',
  amount_waived: 'routine',
};

export function watchLevelForType(type: string): WatchLevel | null {
  return WATCH_LEVEL_BY_TYPE[type] ?? null;
}

/** Bitta daraja uchun: ilovada (qo'ng'iroqcha) va telefonga (push + Telegram). */
export interface WatchChannelPref {
  inApp: boolean;
  phone: boolean;
}

export type WatchPreferences = Record<WatchLevel, WatchChannelPref>;
/** Bazada faqat odam O'ZGARTIRGAN darajalar turadi; yo'q kalit = rol defaulti. */
export type StoredWatchPreferences = Partial<WatchPreferences>;

/**
 * Rol defaulti. Rahbarga — faqat muammo (qaror kerak bo'lgan ishlar
 * ro'yxatda yo'q, ular har doim keladi). Menejer sexni nazorat qiladi —
 * unga sex oqimi ham. Operator uchun oddiy jarayon — uning ishi
 * (haydovchi tayinlash, yetkazishni rejalashtirish), shuning uchun yoniq.
 */
const ROLE_DEFAULTS: Partial<Record<UserRole, Record<WatchLevel, boolean>>> = {
  [UserRole.COMPANY_ADMIN]: { problem: true, workshop: false, routine: false },
  [UserRole.MANAGER]: { problem: true, workshop: true, routine: false },
};

const ALL_ON: Record<WatchLevel, boolean> = {
  problem: true,
  workshop: true,
  routine: true,
};

export function defaultWatchPreferences(role: UserRole | string): WatchPreferences {
  const base = ROLE_DEFAULTS[role as UserRole] ?? ALL_ON;
  return {
    problem: { inApp: base.problem, phone: base.problem },
    workshop: { inApp: base.workshop, phone: base.workshop },
    routine: { inApp: base.routine, phone: base.routine },
  };
}

/**
 * Bazadagi qiymatni tozalaydi: noma'lum kalit tashlanadi, ilovada o'chiq
 * daraja telefonga ham bormaydi (qo'ng'iroqchada yo'q xabar telefonda
 * jiringlasa, odam uni qayerdan topishini bilmasdi).
 */
export function sanitizeWatchPreferences(input: unknown): StoredWatchPreferences {
  const out: StoredWatchPreferences = {};
  if (!input || typeof input !== 'object') return out;
  const raw = input as Record<string, unknown>;
  for (const level of WATCH_LEVELS) {
    const row = raw[level];
    if (!row || typeof row !== 'object') continue;
    const { inApp, phone } = row as Record<string, unknown>;
    if (typeof inApp !== 'boolean') continue;
    out[level] = { inApp, phone: inApp && phone === true };
  }
  return out;
}

export function resolveWatchPreferences(
  role: UserRole | string,
  stored: unknown,
): WatchPreferences {
  return { ...defaultWatchPreferences(role), ...sanitizeWatchPreferences(stored) };
}
