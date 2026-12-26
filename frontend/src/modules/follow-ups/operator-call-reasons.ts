export const FOLLOW_UP_DEFER_REASONS = [
  'comparing_prices',
  'thinking',
  'busy_later',
  'quantity_pending',
  'needed_later',
  'other',
] as const;

export type FollowUpDeferReason = (typeof FOLLOW_UP_DEFER_REASONS)[number];


export function formatOperatorCallReason(
  category: string | null | undefined,
  note: string | null | undefined,
  t: (key: string) => string,
  /** Tarjima guruhi yoki kod → nom (voz kechish sababi — `useDeclineReasons`). */
  names: 'followUpDeferReasons' | ((code: string) => string),
): string | null {
  const detail = note?.trim();
  if (!category) return detail || null;
  const label = typeof names === 'function' ? names(category) : t(`${names}.${category}`);
  if (category === 'other') return detail || label;
  return detail ? `${label} — ${detail}` : label;
}
