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

/** Qadoqlashga yaqin — qolgan vaqt shu daqiqadan kam (egasi, 2026-12-17). */
export const DRYING_SOON_MINUTES = 30;

export type DryingSignal = 'ready' | 'soon' | 'drying' | 'none';

export function dryingSignal(
  washedAt: string | null | undefined,
  dryReadyAt: string | null | undefined,
  now: number,
): DryingSignal {
  const state = dryingState(washedAt, dryReadyAt, now);
  if (!state) return 'none';
  if (state.ready) return 'ready';
  if (state.remaining <= DRYING_SOON_MINUTES) return 'soon';
  return 'drying';
}

/** Buyum turidagi va serverdagi chegara bilan bir xil. */
export const DRYING_MINUTES_MAX = 72 * 60;

const COMMON_TIMES = [60, 120, 180, 240, 360];

/** Tayyor vaqtlar: odatdagisi har doim ro'yxatda, o'z o'rnida. */
export function dryingTimeOptions(usual: number | null | undefined): number[] {
  return [...new Set([...COMMON_TIMES, ...(usual ? [usual] : [])])].sort((a, b) => a - b);
}

/**
 * «odatda 2 soat» faqat turning o'z vaqti turganda rost; xodim shu buyumga
 * boshqa vaqt qo'ygan bo'lsa — «belgilangan 4 soat». `usual` noma'lum — eski javob.
 */
export function dryingTimeKey(total: number, usual: number | null | undefined): 'usual' | 'set' {
  return usual === undefined || total === usual ? 'usual' : 'set';
}
