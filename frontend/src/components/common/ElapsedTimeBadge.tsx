import { useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatDurationMinutes,
  type StageDurationKind,
} from '@/lib/stage-duration';
import { useTranslation } from '@/i18n';

const STUCK_MINUTES = 180;
const WARN_MINUTES = 90;

export function ElapsedTimeBadge({
  startedAt,
  elapsedMinutes,
  completedMinutes,
  mode = 'elapsed',
  context = 'generic',
  className,
}: {
  startedAt?: string | null;
  elapsedMinutes?: number | null;
  completedMinutes?: number | null;
  mode?: 'elapsed' | 'completed';
  context?: StageDurationKind | 'generic' | 'pickup' | 'delivery';
  className?: string;
}) {
  const { t } = useTranslation();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (mode === 'completed' || !startedAt) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, [mode, startedAt]);

  const minutes = useMemo(() => {
    if (mode === 'completed') {
      return completedMinutes ?? null;
    }
    if (startedAt) {
      const ms = Date.now() - new Date(startedAt).getTime();
      return Math.max(0, Math.round(ms / 60_000));
    }
    return elapsedMinutes ?? null;
  }, [mode, startedAt, elapsedMinutes, completedMinutes, tick]);

  if (minutes == null) return null;

  const duration = formatDurationMinutes(minutes, t);
  const completedKey =
    context === 'pickup'
      ? 'tasks.timing.pickupCompleted'
      : context === 'delivery'
        ? 'tasks.timing.deliveryCompleted'
        : context === 'wash'
          ? 'tasks.timing.washCompleted'
          : context === 'pack'
            ? 'tasks.timing.packCompleted'
            : context === 'queue'
              ? 'tasks.timing.queueWait'
              : 'tasks.timing.completedIn';

  const label =
    mode === 'completed'
      ? t(completedKey, { time: duration })
      : t('tasks.timing.elapsed', { time: duration });

  const classes =
    mode === 'completed'
      ? 'bg-muted text-muted-foreground border border-border'
      : minutes >= STUCK_MINUTES
        ? 'bg-destructive/10 text-destructive border border-destructive/30'
        : minutes >= WARN_MINUTES
          ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-700/40'
          : 'bg-muted text-muted-foreground border border-border';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        classes,
        className,
      )}
    >
      <Clock className="size-3 shrink-0" />
      {label}
    </span>
  );
}

/** Inline matn (buyum qatorlari uchun). */
export function ElapsedTimeText({
  completedMinutes,
  context = 'generic',
  className,
}: {
  completedMinutes: number;
  context?: StageDurationKind | 'generic' | 'pickup' | 'delivery';
  className?: string;
}) {
  const { t } = useTranslation();
  const duration = formatDurationMinutes(completedMinutes, t);
  const completedKey =
    context === 'pickup'
      ? 'tasks.timing.pickupCompleted'
      : context === 'delivery'
        ? 'tasks.timing.deliveryCompleted'
        : context === 'wash'
          ? 'tasks.timing.washCompleted'
          : context === 'pack'
            ? 'tasks.timing.packCompleted'
            : context === 'queue'
              ? 'tasks.timing.queueWait'
              : 'tasks.timing.completedIn';

  return (
    <span className={cn('text-xs text-muted-foreground', className)}>
      {t(completedKey, { time: duration })}
    </span>
  );
}
