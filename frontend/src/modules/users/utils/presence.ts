/** Xodim faolligi — onlayn (SSE) + oxirgi ko‘rilgan vaqt. */

export function formatPresenceLabel(
  input: {
    isOnline?: boolean;
    lastSeenAt?: string | null;
  },
  t: (key: string, params?: Record<string, string | number>) => string,
  formatDateTime: (iso: string) => string,
): string {
  if (input.isOnline) return t('users.presence.online');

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
