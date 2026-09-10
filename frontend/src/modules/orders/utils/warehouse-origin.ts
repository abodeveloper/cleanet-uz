/**
 * Ombor kelib chiqishi — backend `order-storage.util.ts` oynasi.
 *
 * Joy maydoni o'chirilgan korxonada ham «ombordan kelgan» eslanadi:
 * `previous_warehouse_location = '*'`. Bu real slot emas — taklifga
 * tushmasligi kerak.
 */

/** Backend `WAREHOUSE_ORIGIN_MARKER` bilan bir xil bo'lishi shart. */
export const WAREHOUSE_ORIGIN_MARKER = '*';

export function isWarehouseOriginMarker(
  value: string | null | undefined,
): boolean {
  return value?.trim() === WAREHOUSE_ORIGIN_MARKER;
}

/** Buyum ombordan chiqqanmi (joy kodi yoki faqat «omborda edi» belgisi). */
export function hasWarehouseOrigin(
  value: string | null | undefined,
): boolean {
  return Boolean(value?.trim());
}

/**
 * Taklif qilinadigan JOY kodi. Marker bo'lsa `null` — odamga «oldingi
 * joy: *» deb yolg'on slot ko'rsatilmasin.
 */
export function warehouseOriginSlot(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim();
  if (!trimmed || isWarehouseOriginMarker(trimmed)) return null;
  return trimmed;
}
