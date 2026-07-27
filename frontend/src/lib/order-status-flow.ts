/** Backend ORDER_STATUS_FLOW bilan bir xil tartib */
export const ORDER_STATUS_FLOW = [
  'pending',
  'in_transit',
  'queued',
  'washing',
  'washed',
  'packaging',
  'packaged',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
] as const;

export type OrderStatusCode = (typeof ORDER_STATUS_FLOW)[number];

/** Buyurtma detail oqimi + ombor holdlari (completed yo‘q). */
export const WIP_OPEN_STATUSES = [
  'pending',
  'in_transit',
  'queued',
  'washing',
  'washed',
  'packaging',
  'packaged',
  'pending_storage',
  'in_storage',
  'ready_for_delivery',
  'out_for_delivery',
] as const;