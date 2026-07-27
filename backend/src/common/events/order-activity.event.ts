import { OrderActivityType, OrderLifecycleStatus } from '../enums';

// Har bir buyurtma faoliyati (activity log) yozilganda tarqatiladigan domain hodisa.
// Bildirishnoma moduli shu hodisani tinglaydi — buyurtma moduli notification haqida bilmaydi (decoupling).
export const ORDER_ACTIVITY_EVENT = 'order.activity';

export interface OrderActivityEvent {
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
