/** Xodim faolligi — onlayn (SSE) + oxirgi ko‘rilgan vaqt. */

interface PresenceInput {
  isOnline?: boolean;
  lastSeenAt?: string | null;
  /** `null` — hisob ochilgan, lekin xodim HALI KIRMAGAN. */
  firstLoginAt?: string | null;
}

/**
 * Xodim hisob ochilgandan beri umuman kirmaganmi. Bu «uzoq vaqt kirmagan»
 * dan BOSHQA holat: rahbar uchun «parolni berdimmi, ilovani o'rnatdimi?»
 * degan savol. Maydon kelmasa (eski javob) — oxirgi faollikka qaraladi.
 */
export function hasNeverSignedIn(input: PresenceInput): boolean {
  if (input.isOnline) return false;
  if (input.firstLoginAt !== undefined) return input.firstLoginAt === null;
  return !input.lastSeenAt;
}

export function formatPresenceLabel(
  input: PresenceInput,
  t: (key: string, params?: Record<string, string | number>) => string,
  formatDateTime: (iso: string) => string,
): string {
  if (input.isOnline) return t('users.presence.online');
  if (hasNeverSignedIn(input)) return t('users.presence.never');

  const iso = input.lastSeenAt;
  if (!iso) return t('users.presence.never');

  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return formatDateTime(iso);

  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return t('users.presence.justNow');
  if (minutes < 60) return t('users.presence.minutesAgo', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('users.presence.hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('users.presence.daysAgo', { count: days });
  return formatDateTime(iso);
}
