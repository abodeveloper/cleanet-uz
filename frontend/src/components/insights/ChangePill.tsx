import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { metricChange } from '@/modules/insights';

/**
 * O'tgan teng davr bilan farq. O'q — faqat yo'nalish (oshdi/kamaydi),
 * RANG — yaxshi/yomon: bajarilish vaqti oshsa o'q tepaga, rang qizil.
 * Foizdagi ko'rsatkichda farq PUNKT bilan.
 */
export function ChangePill({
  cur,
  prev,
  higherIsBetter,
  kind = 'relative',
}: {
  cur: number | null;
  prev: number | null;
  higherIsBetter: boolean;
  kind?: 'relative' | 'points';
}) {
  const { t } = useTranslation();
  const ch = metricChange(cur, prev, higherIsBetter, kind);
  if (ch.pct == null) {
    return (
      <span className="text-xs text-muted-foreground">
        {t('insights.metrics.noCompare')}
      </span>
    );
  }
  const Icon = ch.pct > 0 ? ArrowUpRight : ch.pct < 0 ? ArrowDownRight : Minus;
  const value = `${ch.pct > 0 ? '+' : ch.pct < 0 ? '−' : ''}${formatNumber(Math.abs(ch.pct))}`;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums',
        ch.good === true &&
          'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
        ch.good === false && 'bg-red-500/12 text-red-700 dark:text-red-400',
        ch.good == null && 'bg-muted text-muted-foreground',
      )}
    >
      <Icon className="size-3.5" />
      {ch.pct === 0
        ? t('insights.metrics.noChange')
        : kind === 'points'
          ? t('insights.metrics.changePoints', { value })
          : t('insights.metrics.changePct', { value })}
    </span>
  );
}
