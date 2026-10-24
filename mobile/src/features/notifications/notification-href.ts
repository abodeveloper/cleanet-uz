/**
 * Bildirishnoma bosilganda qayerga o'tish.
 *
 * Backend `data.url` yuboradi (web ham shuni o'qiydi). Eski yozuvlarda
 * faqat `orderId` / `customerId` bo'lishi mumkin — zaxira shu uchun.
 * Tashqi URL rad etiladi (faqat ilova ichidagi yo'l).
 */
export function resolveNotificationHref(
  data:
    | {
        url?: unknown;
        orderId?: unknown;
        customerId?: unknown;
        ask?: unknown;
      }
    | null
    | undefined,
): string | null {
  if (!data) return null;

  // Ertalabki tahlil — AI yordamchi ekrani shu savol bilan ochiladi
  // (web'da chat oynasi). `url` (bosh sahifa) eski ilovalar uchun zaxira.
  if (data.ask === 'health') return '/assistant?ask=health';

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
