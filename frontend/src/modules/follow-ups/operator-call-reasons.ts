export const FOLLOW_UP_DEFER_REASONS = [
  'comparing_prices',
  'thinking',
  'busy_later',
  'quantity_pending',
  'needed_later',
  'other',
] as const;

export type FollowUpDeferReason = (typeof FOLLOW_UP_DEFER_REASONS)[number];

export const OPERATOR_DECLINE_REASONS = [
  'price',
  'schedule',
  'not_needed',
  'went_elsewhere',
  'other',
] as const;

export type OperatorDeclineReason = (typeof OPERATOR_DECLINE_REASONS)[number];

type ReasonLabelPrefix = 'followUpDeferReasons' | 'operatorDeclineReasons';

export function formatOperatorCallReason(
  category: string | null | undefined,
  note: string | null | undefined,
  t: (key: string) => string,
  prefix: ReasonLabelPrefix,
): string | null {
  const detail = note?.trim();
  if (!category) return detail || null;
  const label = t(`${prefix}.${category}`);
  if (category === 'other') return detail || label;
  return detail ? `${label} — ${detail}` : label;
}
