import { OrderActivityType, OrderLifecycleStatus } from '../enums';

// Har bir buyurtma faoliyati (activity log) yozilganda tarqatiladigan domain hodisa.
// Bildirishnoma moduli shu hodisani tinglaydi — buyurtma moduli notification haqida bilmaydi (decoupling).
export const ORDER_ACTIVITY_EVENT = 'order.activity';

export interface OrderActivityEvent {
  /**
   * Manba jurnal yozuvi (`order_activity_logs.id`) va ayni paytda yetkazish
   * navbatidagi qatorning kaliti. Tinglovchi shu ID bo'yicha navbat qatorini
   * ATOMAR egallaydi — cron bilan bir xabarni ikki marta yubormaslik uchun.
   * Eski (navbatdan oldingi) hodisalarda bo'lmasligi mumkin.
   */
  activityLogId?: string;
  companyId: string;
  orderId: string;
  activityType: OrderActivityType;
  orderItemId?: string | null;
  shortId?: string | null;
  fromStatus?: OrderLifecycleStatus | null;
  toStatus?: OrderLifecycleStatus | null;
  performedById?: string | null;
  performedByRole?: string | null;
  metadata?: Record<string, unknown> | null;
}
