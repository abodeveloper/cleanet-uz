export type LogisticsAttentionKind = 'pickup' | 'delivery';

export interface OrderLogisticsAttentionInput {
  status: string;
  fulfillmentMode?: string | null;
  pickupMode?: string | null;
  deliveryMode?: string | null;
  driverId?: string | null;
  deliveryDriverId?: string | null;
}

/** Ro'yxat «E'tibor» ustuni: haydovchi kerak, lekin biriktirilmagan. */
export function resolveOrderLogisticsAttention(
  order: OrderLogisticsAttentionInput,
): LogisticsAttentionKind[] {
  if ((order.fulfillmentMode ?? 'workshop') !== 'workshop') return [];

  const kinds: LogisticsAttentionKind[] = [];
  const pickupMode = order.pickupMode ?? 'driver';
  const deliveryMode = order.deliveryMode ?? 'driver';

  if (
    pickupMode === 'driver' &&
    !order.driverId &&
    (order.status === 'pending' || order.status === 'in_transit')
  ) {
    kinds.push('pickup');
  }

  if (
    deliveryMode === 'driver' &&
    !order.deliveryDriverId &&
    (order.status === 'packaged' ||
      order.status === 'ready_for_delivery' ||
      order.status === 'out_for_delivery')
  ) {
    kinds.push('delivery');
  }

  return kinds;
}
