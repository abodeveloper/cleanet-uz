import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';

/**
 * Berilgan sanagacha (yoki undan o'tgan) qancha vaqt qolganini hisoblaydi.
 * `followUps.timeUntil.*` matnlaridan foydalanadi — umumiy vaqt iboralari.
 */
/** "Yaqin" (sariq) holat chegarasi — standart 2 soat. */
const DEFAULT_SOON_MS = 2 * 3600000;

export function useCountdown(targetAt: string, soonThresholdMs = DEFAULT_SOON_MS) {
  const { t } = useTranslation();
  const now = Date.now();
  const target = new Date(targetAt).getTime();
  const diffMs = target - now;
  const isOverdue = diffMs < 0;
  const absMs = Math.abs(diffMs);

  const totalMins = Math.floor(absMs / 60000);
  const totalHours = Math.floor(absMs / 3600000);
  const totalDays = Math.floor(absMs / 86400000);

  let duration: string;
  if (absMs < 60000) {
    return { label: t('followUps.timeUntil.now'), isOverdue, isSoon: true };
  } else if (absMs < 3600000) {
    duration = t('followUps.timeUntil.mins', { n: String(totalMins) });
  } else if (absMs < 86400000) {
    const remMins = totalMins % 60;
    duration =
      remMins > 0
        ? t('followUps.timeUntil.hoursMin', {
            h: String(totalHours),
            m: String(remMins),
          })
        : t('followUps.timeUntil.hours', { n: String(totalHours) });
  } else {
    const remHours = totalHours % 24;
    duration =
      remHours > 0
        ? t('followUps.timeUntil.daysHours', {
            d: String(totalDays),
            h: String(remHours),
          })
        : t('followUps.timeUntil.days', { n: String(totalDays) });
  }

  const label = isOverdue
    ? t('followUps.timeUntil.late', { time: duration })
    : t('followUps.timeUntil.remaining', { time: duration });

  const isSoon = !isOverdue && diffMs < soonThresholdMs;
  return { label, isOverdue, isSoon };
}

export function TimeCountdownBadge({
  targetAt,
  soonThresholdMs,
}: {
  targetAt: string;
  soonThresholdMs?: number;
}) {
  const { label, isOverdue, isSoon } = useCountdown(targetAt, soonThresholdMs);

  const classes = isOverdue
    ? 'bg-destructive/10 text-destructive border border-destructive/30'
    : isSoon
      ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-700/40'
      : 'bg-muted text-muted-foreground border border-border';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        classes,
      )}
    >
      <Clock className="size-3 shrink-0" />
      {label}
    </span>
  );
}
