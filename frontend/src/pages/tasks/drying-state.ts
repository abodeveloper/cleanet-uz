const minutesBetween = (from: number, to: number) => Math.max(0, Math.floor((to - from) / 60_000));

/**
 * Quritish holati. Vaqt `null` — kutilmaydi, `remaining` 0 — vaqt to'lgan.
 * Taqiq emas (egasi, 2026-12-09): qurigan-qurimaganini odam ko'rib biladi.
 */
export function dryingState(washedAt: string | null | undefined, dryReadyAt: string | null | undefined, now: number) {
  if (!washedAt || !dryReadyAt) return null;
  const washed = new Date(washedAt).getTime();
  const ready = new Date(dryReadyAt).getTime();
  if (!(ready > washed)) return null;
  return {
    passed: minutesBetween(washed, now),
    usual: minutesBetween(washed, ready),
    remaining: minutesBetween(now, ready),
    ready: now >= ready,
  };
}
