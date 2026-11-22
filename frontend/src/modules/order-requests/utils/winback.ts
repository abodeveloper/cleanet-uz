type TFn = (key: string, params?: Record<string, string | number>) => string;

/** «har 3 oyda», «har 5 haftada», «har 40 kunda» — mijozning odatiy ritmi. */
export function rhythmLabel(days: number, t: TFn): string {
  if (days >= 60)
    return t('customers.winback.rhythm.months', {
      count: Math.round(days / 30),
    });
  if (days >= 14) return t('customers.winback.rhythm.weeks', { count: Math.round(days / 7) });
  return t('customers.winback.rhythm.days', { count: Math.max(1, days) });
}

/** «4 oy», «3 hafta», «12 kun» — kechikish yoki jimlik. */
export function spanLabel(days: number, t: TFn): string {
  if (days >= 60) return t('customers.winback.span.months', { count: Math.round(days / 30) });
  if (days >= 14) return t('customers.winback.span.weeks', { count: Math.round(days / 7) });
  return t('customers.winback.span.days', { count: Math.max(1, days) });
}
