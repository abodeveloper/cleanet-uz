/**
 * Bildirishnoma bosilganda qayerga o'tish.
 * Backend `data.url` yuboradi; eski yozuvlarda orderId/customerId zaxira.
 */
export function resolveNotificationHref(
  data:
    | {
        url?: unknown;
        orderId?: unknown;
        customerId?: unknown;
      }
    | null
    | undefined,
): string | null {
  if (!data) return null;

  const url = typeof data.url === 'string' ? data.url.trim() : '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;

  if (typeof data.orderId === 'string' && data.orderId) {
    return `/orders/${data.orderId}`;
  }
  if (typeof data.customerId === 'string' && data.customerId) {
    return `/customers/${data.customerId}`;
  }

  return null;
}
