/** Oxirgi faollik shu oynada bo‘lsa — onlayn deb hisoblanadi. */
export const USER_ONLINE_WINDOW_MS = 2 * 60_000;

/**
 * Onlayn = yaqinda faol (so‘rov / login / SSE).
 * Sof SSE isOnline emas: Nest/proxy ba’zan ulanishni yopmay, «abadiy onlayn» qilib qo‘yardi.
 */
export function isUserOnline(
  lastSeenAt: Date | string | null | undefined,
  now = Date.now(),
): boolean {
  if (!lastSeenAt) return false;
  const at =
    lastSeenAt instanceof Date
      ? lastSeenAt.getTime()
      : new Date(lastSeenAt).getTime();
  if (Number.isNaN(at)) return false;
  return now - at < USER_ONLINE_WINDOW_MS;
}
