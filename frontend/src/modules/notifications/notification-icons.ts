import {
  DoorOpen,
  Navigation,
  KeyRound,
  OctagonX,
  ArrowLeftRight,
  Target,
  TrendingDown,
  Trophy,
  AlarmClock,
  TrendingUp,
  AlertTriangle,
  BadgeCheck,
  BookMarked,
  Ban,
  Bell,
  CalendarClock,
  CalendarX,
  CircleCheck,
  ClipboardList,
  Coins,
  Droplets,
  Eraser,
  Gift,
  HandCoins,
  MapPin,
  MapPinOff,
  MessageSquareWarning,
  Package,
  PackageCheck,
  PackageOpen,
  PackagePlus,
  PauseCircle,
  Percent,
  PhoneCall,
  MessageCircle,
  PhoneMissed,
  Radio,
  ReceiptText,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Eye,
  Truck,
  Undo2,
  Repeat,
  UserCheck,
  UserPlus,
  Wallet,
  Warehouse,
  Zap,
  type LucideIcon,
  PlugZap,
  WifiOff,
  Gauge,
  Moon,
  Car,
} from 'lucide-react';
import type { NotificationCategory } from './types/notification.types';

/**
 * Bildirishnoma ikonkalari — web va mobil UCHUN BITTA manba.
 *
 * Ikonka aniq TURdan olinadi; rang (ohang) esa avval tur/msg ma'nosidan,
 * bo'lmasa kategoriyadan. Web Tailwind / mobil token — ohang nomi bo'yicha.
 */
export const CATEGORY_ICON: Record<NotificationCategory, LucideIcon> = {
  order: Package,
  task: Truck,
  payment: Wallet,
  warehouse: Warehouse,
  system: Bell,
};

export type NotificationTone =
  | 'info'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'muted';

export const CATEGORY_TONE: Record<NotificationCategory, NotificationTone> = {
  order: 'info',
  task: 'primary',
  payment: 'success',
  warehouse: 'warning',
  system: 'muted',
};

// Har bir bildirishnoma turi uchun mos ikonka.
const TYPE_ICON: Record<string, LucideIcon> = {
  // Yangi buyurtma
  order_created: ClipboardList,
  delivery_pool_open: Package,
  driver_return_request: Undo2,
  order_transfer_request: Repeat,
  order_transfer_answered: Repeat,
  order_claimed: PackageCheck,
  express_waiting: Zap,
  urgent_waiting: AlertTriangle,
  order_marked_urgent: AlertTriangle,
  order_urgent_cleared: Zap,
  order_type_changed: Zap,
  promise_recalculated: CalendarClock,
  express_stuck_wash: Zap,
  express_stuck_pack: Zap,
  express_stuck_ready: Zap,
  urgent_stuck_wash: AlertTriangle,
  urgent_stuck_pack: AlertTriangle,
  urgent_stuck_ready: AlertTriangle,
  logistics_unassigned_overdue: AlertTriangle,
  logistics_absent_holds: AlertTriangle,
  logistics_driver_overdue: AlertTriangle,
  logistics_stuck_en_route: Navigation,
  logistics_stuck_in_van: Truck,
  logistics_stuck_handover: AlarmClock,
  logistics_signal_lost: Radio,
  logistics_missing_coords: MapPin,
  logistics_pause_overrun: PauseCircle,
  logistics_visit_mismatch: MapPin,
  logistics_driver_shortage: Truck,
  logistics_drivers_called: PhoneCall,
  off_hours_order_open: Truck,
  off_hours_order_unclaimed: Truck,
  // Olib kelish
  pickup_driver_assigned: Truck,
  pickup_reminder: AlarmClock,
  // Joyida yuvish
  on_site_washer_assigned: MapPin,
  on_site_reminder: AlarmClock,
  on_site_rewash_requested: RotateCcw,
  on_site_completed: CircleCheck,
  // Sexga qabul
  intake_pending: PackagePlus,
  customer_dropoff_waiting: PackagePlus,
  // Yuvish navbati
  pickup_items_recorded: Droplets,
  order_items_added: PackagePlus,
  item_rewash: RotateCcw,
  washer_join_requested: UserPlus,
  washer_joined: UserCheck,
  // Qadoqlash
  item_washed: Package,
  packager_join_requested: UserPlus,
  packager_joined: UserCheck,
  // Buyurtma tayyor
  order_packaged: PackageCheck,
  // Yetkazish
  delivery_driver_assigned: Truck,
  delivery_rescheduled: CalendarClock,
  delivery_reminder: AlarmClock,
  delivery_completed: CircleCheck,
  returned_from_delivery: Undo2,
  dispatch_staff_handed: PackageOpen,
  dispatch_driver_received: PackageCheck,
  dispatch_confirmed: PackageCheck,
  dispatch_undone: Undo2,
  // To'lovlar
  payment_received: Wallet,
  payment_collected_by_driver: HandCoins,
  payment_collected_by_on_site_washer: HandCoins,
  payment_handover_confirmed: BadgeCheck,
  payment_handover_rejected: AlertTriangle,
  debt_repaid: Coins,
  amount_waived: Percent,
  waiver_requested: Eraser,
  waiver_approved: BadgeCheck,
  waiver_rejected: Scale,
  order_closed: CircleCheck,
  // Ombor
  storage_requested: PackageOpen,
  storage_confirmed: Warehouse,
  storage_retrieval_prior: CalendarClock,
  storage_retrieval_today: CalendarClock,
  promise_deadline_prior: CalendarClock,
  promise_deadline_today: CalendarClock,
  promise_deadline_overdue: AlertTriangle,
  // Qayta qo'ng'iroq
  followup_reminder: PhoneCall,
  // Sifat nazorati
  quality_call_reminder: Sparkles,
  quality_complaint: MessageSquareWarning,
  customer_rating_low: MessageSquareWarning,
  bot_order_request: PhoneCall,
  instagram_request: MessageCircle,
  instagram_ai_handoff: MessageCircle,
  bot_ai_handoff: MessageCircle,
  instagram_message: MessageCircle,
  telegram_message: MessageCircle,
  order_request_assigned: MessageCircle,
  order_request_callback: PhoneCall,
  missed_call_request: PhoneMissed,
  order_request_slow: CalendarClock,
  // Qarz muddati
  debt_reminder: CalendarClock,
  // Chiqim tasdig'i
  expense_pending: ReceiptText,
  expense_cash_ack: ReceiptText,
  money_transfer_pending: HandCoins,
  money_transfer_confirmed: CircleCheck,
  money_transfer_rejected: Undo2,
  money_transfer_cancelled: Ban,
  cash_close_shortage: AlertTriangle,
  cash_close_surplus: Scale,
  // Davomat
  attendance_late: AlarmClock,
  attendance_early_leave: AlarmClock,
  attendance_absent: CalendarX,
  // Ertalabki biznes tahlili — AI yordamchi tugmasi bilan bir xil belgi.
  business_health_daily: Sparkles,
  // Haftalik xulosa — «Tahlil» sahifasiga olib boradi.
  business_health_weekly: Sparkles,
  // AI yordamchidan so'ralgan buyurtma kuzatuvi.
  assistant_watch: Eye,
  assistant_reminder: AlarmClock,
  assistant_staff_message: Bell,
  assistant_metric_watch: TrendingUp,
  attendance_review_pending: MapPin,
  attendance_face_rejected: ShieldAlert,
  attendance_reminder: AlarmClock,
  attendance_checkout_reminder: DoorOpen,
  attendance_changed: ClipboardList,
  vehicle_power_cut: PlugZap,
  vehicle_offline: WifiOff,
  vehicle_overspeed: Gauge,
  vehicle_after_hours: Moon,
  vehicle_not_returned: Warehouse,
  vehicle_handover_request: KeyRound,
  vehicle_handover_decided: KeyRound,
  vehicle_assigned: Car,
  vehicle_taken: Car,
  vehicle_driver_conflict: AlertTriangle,
  vehicle_released_away: MapPinOff,
  vehicle_engine_stopped: OctagonX,
  vehicle_engine_resumed: KeyRound,
  expense_approved: CircleCheck,
  expense_rejected: Ban,
  loss_case_resolved: Scale,
  loss_case_reopened: RotateCcw,
  // Yopish — kalendar amali; jarima/mukofot ikonkalaridan ataylab boshqa.
  payroll_closed_auto: Wallet,
  // Tarif o'zgarishi — pul o'zi emas, SHART o'zgardi.
  pay_rate_changed: ArrowLeftRight,
  rewash_charged: RotateCcw,
  rewash_rule_changed: ClipboardList,
  rewash_rule_cancelled: Undo2,
  pay_rate_cancelled: RotateCcw,
  pay_base_changed: ArrowLeftRight,
  incentive_rule_created: Trophy,
  incentive_rule_changed: Trophy,
  incentive_rule_paused: PauseCircle,
  incentive_rule_resumed: Trophy,
  incentive_rule_cancelled: RotateCcw,
  incentive_team_reached: Target,
  incentive_awarded: Trophy,
  incentive_missed: TrendingDown,
  incentive_cancelled: RotateCcw,
  payroll_penalty_recorded: Scale,
  payroll_bonus_recorded: Gift,
  payroll_penalty_deleted: CircleCheck,
  payroll_bonus_deleted: Ban,
  // Xavfsizlik
  security_first_login: UserCheck,
  security_new_device: ShieldCheck,
  security_login_bruteforce: ShieldAlert,
  security_face_rejected: ShieldAlert,
  // Obuna
  rules_updated: BookMarked,
  subscription_expiring: CalendarClock,
  sms_balance_low: Wallet,
  sms_balance_empty: Wallet,
  eskiz_balance_low: Wallet,
  subscription_expired: CalendarX,
  subscription_renewed: BadgeCheck,
  subscription_suspended: PauseCircle,
  subscription_resumed: BadgeCheck,
  subscription_cancelled: Ban,
  subscription_payment_cancelled: Ban,
  ai_budget_warning: Sparkles,
  ai_budget_exhausted: Sparkles,
  ai_own_key_failed: KeyRound,
};

/**
 * Tur bo'yicha ohang — kategoriya yashil/ko'kni «jarima»da ham saqlamasin.
 * Qizil = jarima / rad / xavf. Sariq = ogohlantirish / muddat / kutish.
 */
const TYPE_TONE: Partial<Record<string, NotificationTone>> = {
  money_transfer_pending: 'warning',
  money_transfer_confirmed: 'success',
  money_transfer_rejected: 'danger',
  money_transfer_cancelled: 'muted',
  cash_close_shortage: 'danger',
  cash_close_surplus: 'warning',
  attendance_late: 'warning',
  attendance_early_leave: 'warning',
  attendance_absent: 'danger',
  business_health_daily: 'warning',
  business_health_weekly: 'info',
  assistant_watch: 'info',
  assistant_reminder: 'info',
  assistant_staff_message: 'info',
  assistant_metric_watch: 'info',
  attendance_review_pending: 'warning',
  attendance_face_rejected: 'danger',
  attendance_reminder: 'warning',
  attendance_checkout_reminder: 'warning',
  vehicle_power_cut: 'danger',
  vehicle_offline: 'warning',
  vehicle_overspeed: 'warning',
  vehicle_after_hours: 'danger',
  vehicle_not_returned: 'warning',
  vehicle_handover_request: 'warning',
  vehicle_handover_decided: 'info',
  vehicle_assigned: 'info',
  vehicle_taken: 'warning',
  vehicle_driver_conflict: 'warning',
  vehicle_released_away: 'warning',
  vehicle_engine_stopped: 'danger',
  vehicle_engine_resumed: 'success',
  // ——— Qizil ———
  payment_handover_rejected: 'danger',
  waiver_rejected: 'danger',
  payroll_penalty_recorded: 'danger',
  payroll_bonus_deleted: 'danger',
  quality_complaint: 'danger',
  customer_rating_low: 'danger',
  expense_rejected: 'danger',
  security_login_bruteforce: 'danger',
  security_face_rejected: 'danger',
  subscription_expired: 'danger',
  subscription_cancelled: 'danger',
  subscription_payment_cancelled: 'danger',
  ai_budget_warning: 'warning',
  ai_budget_exhausted: 'danger',
  ai_own_key_failed: 'danger',
  subscription_suspended: 'danger',

  // ——— Sariq ———
  express_waiting: 'warning',
  urgent_waiting: 'warning',
  order_marked_urgent: 'warning',
  express_stuck_wash: 'warning',
  express_stuck_pack: 'warning',
  express_stuck_ready: 'warning',
  urgent_stuck_wash: 'warning',
  urgent_stuck_pack: 'warning',
  urgent_stuck_ready: 'warning',
  logistics_unassigned_overdue: 'warning',
  logistics_absent_holds: 'warning',
  logistics_driver_overdue: 'warning',
  logistics_stuck_en_route: 'warning',
  logistics_stuck_in_van: 'warning',
  logistics_stuck_handover: 'warning',
  logistics_signal_lost: 'warning',
  logistics_missing_coords: 'warning',
  logistics_pause_overrun: 'warning',
  logistics_visit_mismatch: 'warning',
  logistics_driver_shortage: 'warning',
  pickup_reminder: 'warning',
  on_site_reminder: 'warning',
  delivery_reminder: 'warning',
  debt_reminder: 'warning',
  expense_pending: 'warning',
  expense_cash_ack: 'warning',
  payroll_bonus_recorded: 'success',
  incentive_awarded: 'success',
  incentive_team_reached: 'success',
  incentive_missed: 'warning',
  incentive_cancelled: 'danger',
  payroll_penalty_deleted: 'success',
  storage_retrieval_prior: 'warning',
  storage_retrieval_today: 'warning',
  promise_deadline_prior: 'warning',
  promise_deadline_today: 'warning',
  promise_deadline_overdue: 'danger',
  subscription_expiring: 'warning',
  sms_balance_low: 'warning',
  sms_balance_empty: 'danger',
  eskiz_balance_low: 'warning',
  returned_from_delivery: 'warning',
  item_rewash: 'warning',
  on_site_rewash_requested: 'warning',
};

/** `data.msg` aniqroq (bir tur — bir necha matn). */
const MSG_TONE: Partial<Record<string, NotificationTone>> = {
  payment_handover_rejected_penalty: 'danger',
  payment_handover_rejected_debt: 'danger',
  waiver_rejected: 'danger',
  quality_complaint: 'danger',
  expense_rejected: 'danger',

  expense_pending: 'warning',
  expense_cash_ack: 'warning',
  expense_pending_employee: 'warning',
  debt_prior: 'warning',
  debt_today: 'warning',
  express_waiting: 'warning',
  express_waiting_onsite: 'warning',
  express_waiting_watch: 'warning',
  express_waiting_onsite_watch: 'warning',
  urgent_waiting: 'warning',
  urgent_waiting_onsite: 'warning',
  urgent_waiting_watch: 'warning',
  urgent_waiting_onsite_watch: 'warning',
  order_marked_urgent: 'warning',
  order_marked_urgent_watch: 'warning',
  express_stuck_wash: 'warning',
  express_stuck_pack: 'warning',
  express_stuck_ready: 'warning',
  express_stuck_wash_watch: 'warning',
  express_stuck_pack_watch: 'warning',
  urgent_stuck_wash: 'warning',
  urgent_stuck_pack: 'warning',
  urgent_stuck_ready: 'warning',
  urgent_stuck_wash_watch: 'warning',
  urgent_stuck_pack_watch: 'warning',
  pickup_reminder: 'warning',
  pickup_reminder_open: 'warning',
  onsite_reminder: 'warning',
  onsite_reminder_open: 'warning',
  delivery_reminder: 'warning',
  delivery_reminder_open: 'warning',
  storage_prior: 'warning',
  storage_today: 'warning',
  intake_pending_not_accepted: 'warning',
  intake_pending_rework: 'warning',
  returned_for_rewash: 'warning',
  item_rewash: 'warning',
  item_rewash_mine: 'warning',
  item_rewash_driver: 'warning',
  item_rewash_driver_mine: 'warning',
  item_rewash_packager: 'warning',
  item_rewash_packager_mine: 'warning',
  onsite_rewash_requested: 'warning',
  onsite_rewash_requested_pending: 'warning',
  pickup_unassigned: 'warning',
  onsite_unassigned: 'warning',
  delivery_unassigned: 'warning',
  pickup_released: 'warning',
  delivery_released: 'warning',
  driver_return_request: 'warning',
  order_transfer_rejected: 'warning',
  order_transfer_expired: 'warning',
  onsite_released: 'warning',
  order_closed_debt: 'warning',
};

/** Turga mos ikonka, bo'lmasa kategoriyanikini beradi. */
export function notificationIcon(
  type: string,
  category: NotificationCategory,
): LucideIcon {
  return TYPE_ICON[type] ?? CATEGORY_ICON[category] ?? Bell;
}

/**
 * Chapdagi doira rangi: jarima/rad → danger, ogohlantirish → warning,
 * aks holda kategoriya ohangi.
 */
export function notificationTone(
  type: string,
  category: NotificationCategory,
  msg?: string | null,
): NotificationTone {
  const msgKey = typeof msg === 'string' && msg.trim() ? msg.trim() : null;
  if (msgKey && MSG_TONE[msgKey]) return MSG_TONE[msgKey]!;
  if (TYPE_TONE[type]) return TYPE_TONE[type]!;

  // Shoshilinch (sarlavhada alohida qizil belgi) — chap ikonka sariq ogohlantirish.
  if (msgKey && /urgent/.test(msgKey) && !/urgent_cleared/.test(msgKey)) {
    return 'warning';
  }
  if (msgKey && /(_rejected|penalty)$/.test(msgKey)) return 'danger';

  return CATEGORY_TONE[category] ?? 'muted';
}

/**
 * Shoshilinch bildirishnoma — sarlavhada «Shoshilinch» yonidagi belgi uchun.
 * `order_urgent_cleared` bu yerda emas (bayroq olib tashlangan).
 */
export function isUrgentNotification(
  type: string,
  msg?: string | null,
): boolean {
  const key = `${type} ${msg ?? ''}`;
  if (/urgent_cleared/.test(key)) return false;
  return /urgent/.test(key);
}
