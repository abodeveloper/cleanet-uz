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

/** Qurimoqda: joy yozilgan yoki tur vaqti bor. Navbatdan ajratish uchun. */
export function isDryingItem(
  item: {
    itemStatus?: string | null;
    dryingLocation?: string | null;
    washedAt?: string | null;
    dryReadyAt?: string | null;
  },
  now = Date.now(),
) {
  if (item.itemStatus !== 'washed') return false;
  if (item.dryingLocation?.trim()) return true;
  return dryingState(item.washedAt, item.dryReadyAt, now) !== null;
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
