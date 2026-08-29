import {
  AlarmClock,
  BadgeCheck,
  Ban,
  Bell,
  CalendarClock,
  CalendarX,
  CircleCheck,
  ClipboardList,
  Coins,
  Droplets,
  HandCoins,
  MapPin,
  MessageSquareWarning,
  Package,
  PackageCheck,
  PackageOpen,
  PackagePlus,
  PauseCircle,
  Percent,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
  Undo2,
  UserCheck,
  UserPlus,
  Wallet,
  Warehouse,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { NotificationCategory } from './types/notification.types';

/**
 * Bildirishnoma ikonkalari — web va mobil UCHUN BITTA manba.
 *
 * Ikonka aniq TURdan olinadi (shunda hammasi bir xil bo'lib qolmaydi),
 * rang esa kategoriyadan. Rang sinflari bu yerda emas: web Tailwind
 * sinfini, mobil mavzu tokenini ishlatadi — umumiy qismi faqat ohang nomi.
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
  | 'muted';

export const CATEGORY_TONE: Record<NotificationCategory, NotificationTone> = {
  order: 'info',
  task: 'primary',
  payment: 'success',
  warehouse: 'warning',
  system: 'muted',
};

// Har bir bildirishnoma turi uchun mos ikonka. Rang kategoriyadan olinadi,
// ikonka esa aniq turdan — shunda hammasi bir xil bo'lib qolmaydi.
const TYPE_ICON: Record<string, LucideIcon> = {
  // Yangi buyurtma
  order_created: ClipboardList,
  order_claimed: PackageCheck,
  express_waiting: Zap,
  priority_changed: Zap,
  express_stuck_wash: Zap,
  express_stuck_pack: Zap,
  express_stuck_ready: Zap,
  // Olib kelish
  pickup_driver_assigned: Truck,
  pickup_reminder: AlarmClock,
  // Joyida yuvish
  on_site_washer_assigned: MapPin,
  on_site_reminder: AlarmClock,
  on_site_rewash_requested: RotateCcw,
  on_site_completed: CircleCheck,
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
  // To'lovlar
  payment_received: Wallet,
  payment_collected_by_driver: HandCoins,
  payment_collected_by_on_site_washer: HandCoins,
  payment_handover_confirmed: BadgeCheck,
  debt_repaid: Coins,
  amount_waived: Percent,
  order_closed: CircleCheck,
  // Ombor
  storage_requested: PackageOpen,
  storage_confirmed: Warehouse,
  storage_retrieval_prior: CalendarClock,
  storage_retrieval_today: CalendarClock,
  // Qayta qo'ng'iroq
  followup_reminder: PhoneCall,
  // Sifat nazorati
  quality_call_reminder: Sparkles,
  quality_complaint: MessageSquareWarning,
  // Qarz muddati
  debt_reminder: CalendarClock,
  // Xavfsizlik
  security_new_device: ShieldCheck,
  security_login_bruteforce: ShieldAlert,
  // Obuna
  subscription_expiring: CalendarClock,
  subscription_expired: CalendarX,
  subscription_renewed: BadgeCheck,
  subscription_suspended: PauseCircle,
  subscription_resumed: BadgeCheck,
  subscription_cancelled: Ban,
};

/** Turga mos ikonka, bo'lmasa kategoriyanikini beradi. */
export function notificationIcon(
  type: string,
  category: NotificationCategory,
): LucideIcon {
  return TYPE_ICON[type] ?? CATEGORY_ICON[category] ?? Bell;
}
