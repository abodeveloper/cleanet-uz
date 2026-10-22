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
      }
    | null
    | undefined,
): string | null {
  if (!data) return null;

  const url = typeof data.url === 'string' ? data.url.trim() : '';
  // Mobilda «Mashinalar» ekrani hali yo'q — mavjud bo'lmagan sahifa ochilmasin.
  if (url.startsWith('/vehicles')) return null;
  if (url.startsWith('/') && !url.startsWith('//')) return url;

  if (typeof data.orderId === 'string' && data.orderId) {
    return `/orders/${data.orderId}`;
  }
  if (typeof data.customerId === 'string' && data.customerId) {
    return `/customers/${data.customerId}`;
  }

  return null;
}
