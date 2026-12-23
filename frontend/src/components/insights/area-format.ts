import type { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { formatDurationMinutes } from '@/lib/stage-duration';
import type { AreaSentence, AreaState, AreaValue, InsightAreaKey } from '@/modules/insights';

type T = ReturnType<typeof useTranslation>['t'];

export function areaValueText(t: T, { kind, n }: AreaValue): string {
  if (n == null) return '—';
  switch (kind) {
    case 'money':
      // «so'm» sig'masa pastga tushadi, son kesilmaydi.
      return formatMoney(n).replace(/\u00A0(?=\D+$)/, ' ');
    case 'percent':
      return `${formatNumber(n)}%`;
    case 'minutes':
      return formatDurationMinutes(Math.round(n), t);
    case 'hours':
      return formatDurationMinutes(Math.round(n) * 60, t);
    case 'sqm':
      return t('insights.units.sqm', { value: formatNumber(n) });
    default:
      return t(`insights.areas.value.${kind}`, { n: formatNumber(n) });
  }
}

export function areaSentenceText(t: T, { key, params = {} }: AreaSentence): string {
  return t(
    `insights.areas.text.${key}`,
    Object.fromEntries(
      Object.entries(params).map(([k, v]) => [k, typeof v === 'object' ? areaValueText(t, v) : v]),
    ),
  );
}

/** Yozuv rangi yorug' rejimda to'q: och yashil matn o'qilmasdi (egasi, 2026-12-22). */
export const AREA_STATE: Record<AreaState, { dot: string; text: string }> = {
  bad: { dot: 'bg-red-500', text: 'text-red-700 dark:text-red-400' },
  warn: { dot: 'bg-amber-500', text: 'text-amber-800 dark:text-amber-400' },
  good: { dot: 'bg-emerald-500', text: 'text-emerald-900 dark:text-emerald-400' },
  none: { dot: 'bg-muted-foreground/50', text: 'text-muted-foreground' },
};

/** Yuqoridagi holat qatori shu kartaga olib tushadi. */
export const areaAnchor = (key: InsightAreaKey) => `area-${key}`;
