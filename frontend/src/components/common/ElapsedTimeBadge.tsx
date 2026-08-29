import { useMemo } from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatDurationMinutes,
  type StageDurationKind,
} from '@/lib/stage-duration';
import { useNow } from '@/hooks/useNow';
import { useTranslation } from '@/i18n';

const STUCK_MINUTES = 180;
const WARN_MINUTES = 90;

/** Bosqichda o'tgan vaqt — kontekst bilan (muddat «qoldi» bilan chalkashmasin). */
export type ElapsedContext =
  | StageDurationKind
  | 'generic'
  | 'pickup'
  | 'delivery'
  | 'pickup_wait'
  | 'delivery_wait'
  | 'en_route';

function completedLabelKey(context: ElapsedContext): string {
  switch (context) {
    case 'pickup':
    case 'pickup_wait':
      return 'tasks.timing.pickupCompleted';
    case 'delivery':
    case 'delivery_wait':
      return 'tasks.timing.deliveryCompleted';
    case 'en_route':
      return 'tasks.timing.deliveryCompleted';
    case 'wash':
      return 'tasks.timing.washCompleted';
    case 'pack':
      return 'tasks.timing.packCompleted';
    case 'queue':
      return 'tasks.timing.queueWait';
    default:
      return 'tasks.timing.completedIn';
  }
}

/** Faol bosqich — holat StatusBadge'da, vaqt faqat «dan beri» bilan. */
function elapsedLabelKey(_context: ElapsedContext): string {
  return 'tasks.timing.elapsed';
}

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
  context?: ElapsedContext;
  className?: string;
}) {
  const { t } = useTranslation();
  const now = useNow(mode !== 'completed' && Boolean(startedAt));

  const minutes = useMemo(() => {
    if (mode === 'completed') {
      return completedMinutes ?? null;
    }
    if (startedAt) {
      const ms = now - new Date(startedAt).getTime();
      return Math.max(0, Math.round(ms / 60_000));
    }
    return elapsedMinutes ?? null;
  }, [mode, startedAt, elapsedMinutes, completedMinutes, now]);

  if (minutes == null) return null;

  const duration = formatDurationMinutes(minutes, t);
  const label =
    mode === 'completed'
      ? t(completedLabelKey(context), { time: duration })
      : t(elapsedLabelKey(context), { time: duration });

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
      title={label}
    >
      <Clock className="size-3 shrink-0" />
      {label}
    </span>
  );
}

/** Inline matn (buyum qatorlari uchun). Holat yonidagi badge — faqat davomiylik. */
export function ElapsedTimeText({
  completedMinutes,
  context = 'generic',
  className,
}: {
  completedMinutes: number;
  context?: ElapsedContext;
  className?: string;
}) {
  const { t } = useTranslation();
  const duration = formatDurationMinutes(completedMinutes, t);
  const titleKey =
    context === 'pack'
      ? 'tasks.timing.packDurationLabel'
      : context === 'wash'
        ? 'tasks.timing.washDurationLabel'
        : undefined;

  return (
    <span
      className={cn('text-xs text-muted-foreground', className)}
      title={titleKey ? t(titleKey) : duration}
    >
      {duration}
    </span>
  );
}
