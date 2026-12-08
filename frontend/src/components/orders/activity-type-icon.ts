import {
  FileSignature,
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  HandCoins,
  History,
  Home,
  Inbox,
  MapPin,
  Package,
  PackageCheck,
  PackageSearch,
  PackageX,
  Pencil,
  Plus,
  RotateCcw,
  Scale,
  Split,
  Star,
  Trash2,
  Truck,
  Undo2,
  User,
  UserMinus,
  UserPlus,
  Wallet,
  Warehouse,
  XCircle,
  Zap,
  type LucideIcon,
  Shirt,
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
    case 'driver_arrived':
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
    case 'customer_rated':
      return Star;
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
    // Buyum oqimdan chiqishi — belgisi tarixda darrov ko'rinsin.
    case 'order_item_lost':
    case 'order_item_not_arrived':
      return PackageX;
    case 'order_item_found':
      return PackageSearch;
    // Yo'qotish ISHI — buyumning o'zi emas, QAROR o'qi: tarozi belgisi
    // jarima/tovon yozuvlari bilan bir xil.
    case 'loss_case_resolved':
      return Scale;
    case 'loss_case_reopened':
      return RotateCcw;
    case 'order_item_cancelled':
    case 'order_cancelled':
      return XCircle;
    case 'payment_refunded':
    case 'payment_handover_rejected':
      return Undo2;
    case 'waiver_requested':
    case 'waiver_approved':
    case 'waiver_rejected':
      return HandCoins;
    case 'staff_liability_created':
    case 'staff_liability_settled':
      return Scale;
    case 'order_status_changed':
      return ArrowLeftRight;
    case 'intake_pending':
    case 'intake_confirmed':
      return Inbox;
    case 'dispatch_staff_handed':
    case 'dispatch_driver_received':
    case 'dispatch_confirmed':
    case 'dispatch_undone':
    case 'return_handover_undone':
    case 'pickup_handover_undone':
      return PackageCheck;
    case 'contract_attached':
    case 'contract_skipped':
      return FileSignature;
    case 'storage_requested':
    case 'storage_confirmed':
    case 'storage_updated':
    case 'retrieved_from_storage':
      return Warehouse;
    case 'item_work':
      return Shirt;
    case 'returned_from_delivery':
    case 'rewash_charged':
    case 'returned_for_rewash':
      return RotateCcw;
    case 'customer_dropoff_confirmed':
    case 'customer_collected':
      return User;
    case 'logistics_mode_changed':
      return ArrowLeftRight;
    case 'on_site_washer_assigned':
    case 'on_site_en_route':
    case 'on_site_completed':
    case 'on_site_rewash_requested':
      return Home;
    case 'payment_collected_by_on_site_washer':
      return Banknote;
    default:
      return History;
  }
}
