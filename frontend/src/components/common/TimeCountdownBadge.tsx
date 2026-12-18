import { CalendarClock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCountdown } from '@/hooks/useCountdown';
import { useTranslation } from '@/i18n';

/**
 * Rejalashtirilgan muddatgacha qolgan (yoki kechikkan) vaqt.
 * «dan beri» (ElapsedTimeBadge) bilan chalkashmasin — bu faqat MUDDAT.
 */
export function TimeCountdownBadge({
  targetAt,
  soonThresholdMs,
  purpose = 'generic',
}: {
  targetAt: string;
  soonThresholdMs?: number;
  purpose?: 'pickup' | 'delivery' | 'generic';
}) {
  const { t } = useTranslation();
  const { duration, isOverdue, isSoon } = useCountdown(
    targetAt,
    soonThresholdMs,
  );

  if (!duration) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full border border-amber-200/90 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-300',
        )}
      >
        <CalendarClock className="size-3 shrink-0" />
        {t('followUps.timeUntil.now')}
      </span>
    );
  }

  const label = isOverdue
    ? purpose === 'pickup'
      ? t('tasks.timing.latePickup', { time: duration })
      : purpose === 'delivery'
        ? t('tasks.timing.lateDelivery', { time: duration })
        : t('followUps.timeUntil.late', { time: duration })
    : purpose === 'pickup'
      ? t('tasks.timing.untilPickup', { time: duration })
      : purpose === 'delivery'
        ? t('tasks.timing.untilDelivery', { time: duration })
        : t('followUps.timeUntil.remaining', { time: duration });

  const classes = isOverdue
    ? 'bg-destructive/10 text-destructive border border-destructive/30 dark:border-red-400/25 dark:bg-red-400/15 dark:text-red-300'
    : isSoon
      ? 'bg-amber-50 text-amber-700 border border-amber-200/90 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-300'
      : 'bg-sky-50 text-sky-800 border border-sky-200/90 dark:border-sky-400/25 dark:bg-sky-400/15 dark:text-sky-300';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        classes,
      )}
      title={label}
    >
      <CalendarClock className="size-3 shrink-0" />
      {label}
    </span>
  );
}
