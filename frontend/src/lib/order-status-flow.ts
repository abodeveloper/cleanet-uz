/** Backend ORDER_STATUS_FLOW bilan bir xil tartib (sex / workshop). */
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

/**
 * Buyurtma sahifasidagi qadamlar. Mijoz o'zi olib kelsa «Yo'lda», o'zi olib
 * ketsa «Yetkazishga tayyor / Yetkazilmoqda» hech qachon bo'lmaydi — chizilsa
 * odam bo'lmaydigan qadamni kutardi. Joriy holat har doim qoladi (masalan usul
 * yo'lda o'zgargan yoki buyurtma yetkazishdan qaytgan).
 */
export function workshopStatusFlow(order: {
  pickupMode?: string | null;
  deliveryMode?: string | null;
  current: string;
}): OrderStatusCode[] {
  const skipped = new Set<string>([
    ...(order.pickupMode === 'customer' ? ['in_transit'] : []),
    ...(order.deliveryMode === 'customer' ? ['ready_for_delivery', 'out_for_delivery'] : []),
  ]);
  return ORDER_STATUS_FLOW.filter((s) => s === order.current || !skipped.has(s));
}

/**
 * Joyida yuvish buyurtmasi oqimi — sex zanjirisiz.
 * pending → in_transit → washing → completed
 */
export const ON_SITE_ORDER_STATUS_FLOW = [
  'pending',
  'in_transit',
  'washing',
  'completed',
] as const;

export type OnSiteOrderStatusCode = (typeof ON_SITE_ORDER_STATUS_FLOW)[number];

/** Detail stepper uchun joyida statusni 4 qadamga normallashtirish. */
export function resolveOnSiteStepperStatus(status: string): OnSiteOrderStatusCode {
  if (status === 'completed') return 'completed';
  if (status === 'in_transit') return 'in_transit';
  if (
    status === 'washing' ||
    status === 'washed' ||
    status === 'packaging' ||
    status === 'packaged' ||
    status === 'ready_for_delivery' ||
    status === 'out_for_delivery'
  ) {
    return 'washing';
  }
  return 'pending';
}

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