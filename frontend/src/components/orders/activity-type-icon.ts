import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  HandCoins,
  History,
  MapPin,
  Package,
  Pencil,
  Plus,
  Split,
  Trash2,
  Truck,
  User,
  UserMinus,
  UserPlus,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';

/** Hodisa turiga mos ikonka — jurnal va tarix ro'yxatlarida. */
export function activityTypeIcon(type: string): LucideIcon {
  switch (type) {
    case 'order_created':
      return Plus;
    case 'pickup_driver_assigned':
    case 'delivery_driver_assigned':
    case 'delivery_started':
      return Truck;
    case 'en_route_confirmed':
      return MapPin;
    case 'order_items_added':
    case 'pickup_items_recorded':
      return Package;
    case 'item_status_changed':
      return CircleDot;
    case 'washer_joined':
    case 'washer_join_requested':
    case 'packager_joined':
    case 'packager_join_requested':
      return UserPlus;
    case 'washer_removed':
    case 'packager_removed':
      return UserMinus;
    case 'order_claimed':
      return User;
    case 'order_split':
      return Split;
    case 'payment_received':
    case 'debt_repaid':
    case 'payment_collected_by_driver':
      return Banknote;
    case 'amount_waived':
      return HandCoins;
    case 'payment_handover_confirmed':
      return Wallet;
    case 'delivery_completed':
    case 'order_closed':
      return CheckCircle2;
    case 'order_item_corrected':
    case 'order_updated':
      return Pencil;
    case 'order_marked_urgent':
      return AlertTriangle;
    case 'order_type_changed':
    case 'order_urgent_cleared':
    case 'priority_changed':
      return Zap;
    case 'promise_recalculated':
      return CalendarClock;
    case 'order_item_removed':
      return Trash2;
    default:
      return History;
  }
}
