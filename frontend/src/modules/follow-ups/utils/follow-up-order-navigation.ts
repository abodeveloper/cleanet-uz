import type { FollowUpQueueItem } from '../types/follow-up.types';

/** Rejalashtirilgan qo'ng'iroqdan buyurtma formasiga yo'l (web). */
export function buildFollowUpOrderHref(item: FollowUpQueueItem): string {
  const customer = item.customer!;
  const params = new URLSearchParams({
    followUpId: item.id,
    customerId: customer.id,
    phone: customer.phoneNumber,
  });
  return `/orders/new?${params.toString()}`;
}
