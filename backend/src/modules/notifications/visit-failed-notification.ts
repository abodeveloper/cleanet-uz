import { NotificationCategory } from '../../common/enums';
import { DRIVER_RETURN_REASON_UZ } from './notification-actor';
import type { RoutedNotification } from './notification.types';

/** «Mijoz topilmadi» — router (darhol) va skaner (javobsiz qolsa) bitta matnda. */
export function buildVisitFailedNotification(input: {
  orderId: string;
  orderNumber: number;
  customerName: string | null;
  driverName: string | null;
  reason: string | null;
  note: string | null;
}): Omit<RoutedNotification, 'recipientId'> {
  const who = input.driverName ? `Haydovchi ${input.driverName}` : null;
  return {
    category: NotificationCategory.TASK,
    type: 'logistics_visit_failed',
    watch: true,
    title: `Mijoz topilmadi — № ${input.orderNumber}`,
    body: [
      input.reason
        ? `Sabab: ${DRIVER_RETURN_REASON_UZ[input.reason] ?? input.reason}`
        : null,
      input.note ? `Izoh: ${input.note}` : null,
      who ? `Borgan: ${who}` : null,
      'Mijoz bilan yangi vaqt kelishing',
    ]
      .filter(Boolean)
      .join(' · '),
    data: {
      msg: 'logistics_visit_failed',
      // Taxtada shu buyurtma tepada, «Yangi vaqt» tugmasi bilan turadi.
      url: '/operations/logistics',
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      n: input.orderNumber,
      ...(input.customerName ? { customer: input.customerName } : {}),
      ...(input.driverName
        ? { actorRole: 'driver', actorName: input.driverName }
        : {}),
      ...(input.reason ? { returnReason: input.reason } : {}),
      ...(input.note ? { returnNote: input.note } : {}),
    },
  };
}
