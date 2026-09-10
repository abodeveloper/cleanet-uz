/**
 * Sexdan berish / omborda kutish — gilam JAVONDA bo'lishi kerak.
 *
 * Backenddagi `DISPATCH_MISSING_STATUSES` oynasi. Shu bosqichdan
 * yo'qolgan buyum «Sexdan berishda topilmadi» deb o'qiladi.
 */
export const DISPATCH_MISSING_STATUSES = [
  'packaged',
  'pending_storage',
  'in_storage',
  'ready_for_delivery',
] as const;

export type DispatchMissingStatus =
  (typeof DISPATCH_MISSING_STATUSES)[number];

export function isDispatchMissingStatus(
  status?: string | null,
): status is DispatchMissingStatus {
  return (
    !!status &&
    (DISPATCH_MISSING_STATUSES as readonly string[]).includes(status)
  );
}
