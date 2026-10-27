import { useMemo } from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatDurationMinutes,
  formatElapsedSince,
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
  | 'pack_wait'
  | 'pickup'
  | 'pickup_handover'
  | 'pickup_accepted'
  | 'delivery'
  | 'pickup_wait'
  | 'delivery_wait'
  | 'pickup_in_van'
  | 'pickup_assigned'
  | 'delivery_assigned'
  | 'delivery_in_van'
  | 'en_route'
  /** Haydovchi mijoz eshigida — «Yetib keldim» dan beri. */
  | 'at_customer';

function completedLabelKey(context: ElapsedContext): string {
  switch (context) {
    case 'pickup':
    case 'pickup_wait':
      return 'tasks.timing.pickupCompleted';
    case 'pickup_handover':
      return 'tasks.timing.pickupHandover';
    case 'pickup_accepted':
      return 'tasks.timing.pickupAccepted';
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

function completedJustNowKey(context: ElapsedContext): string {
  switch (context) {
    case 'pickup':
    case 'pickup_wait':
      return 'tasks.timing.pickupCompletedJustNow';
    case 'pickup_handover':
      return 'tasks.timing.pickupHandoverJustNow';
    case 'pickup_accepted':
      return 'tasks.timing.pickupAcceptedJustNow';
    case 'delivery':
    case 'delivery_wait':
    case 'en_route':
      return 'tasks.timing.deliveryCompletedJustNow';
    case 'wash':
      return 'tasks.timing.washCompletedJustNow';
    case 'pack':
      return 'tasks.timing.packCompletedJustNow';
    case 'queue':
      return 'tasks.timing.queueWaitJustNow';
    default:
      return 'tasks.timing.completedJustNow';
  }
}

/** InfoRow yorlig‘i — holat StatusBadge’da, vaqt qiymati alohida. */
export function elapsedTitleKey(context: ElapsedContext): string {
  switch (context) {
    case 'wash':
      return 'tasks.timing.elapsedWashTitle';
    case 'pack':
      return 'tasks.timing.elapsedPackTitle';
    case 'queue':
      return 'tasks.timing.elapsedQueueTitle';
    case 'pack_wait':
      return 'tasks.timing.elapsedPackWaitTitle';
    case 'pickup_wait':
      return 'tasks.timing.elapsedPickupWaitTitle';
    case 'pickup_assigned':
      return 'tasks.timing.elapsedPickupAssignedTitle';
    case 'pickup_in_van':
      return 'tasks.timing.elapsedPickupInVanTitle';
    case 'delivery_wait':
      return 'tasks.timing.elapsedDeliveryWaitTitle';
    case 'delivery_assigned':
      return 'tasks.timing.elapsedDeliveryAssignedTitle';
    case 'delivery_in_van':
      return 'tasks.timing.elapsedDeliveryInVanTitle';
    case 'en_route':
      return 'tasks.timing.elapsedEnRouteTitle';
    case 'at_customer':
      return 'tasks.timing.elapsedAtCustomerTitle';
    default:
      return 'tasks.timing.elapsedGenericTitle';
  }
}

export function resolveElapsedMinutes({
  startedAt,
  elapsedMinutes,
  completedMinutes,
  mode = 'elapsed',
  nowMs = Date.now(),
}: {
  startedAt?: string | null;
  elapsedMinutes?: number | null;
  completedMinutes?: number | null;
  mode?: 'elapsed' | 'completed';
  nowMs?: number;
}): number | null {
  if (mode === 'completed') {
    return completedMinutes ?? null;
  }
  if (startedAt) {
    const ms = nowMs - new Date(startedAt).getTime();
    return Math.max(0, Math.round(ms / 60_000));
  }
  return elapsedMinutes ?? null;
}

export function elapsedStuckLevel(
  minutes: number,
): 'ok' | 'warn' | 'stuck' {
  if (minutes >= STUCK_MINUTES) return 'stuck';
  if (minutes >= WARN_MINUTES) return 'warn';
  return 'ok';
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

  const minutes = useMemo(
    () =>
      resolveElapsedMinutes({
        startedAt,
        elapsedMinutes,
        completedMinutes,
        mode,
        nowMs: now,
      }),
    [mode, startedAt, elapsedMinutes, completedMinutes, now],
  );

  if (minutes == null) return null;

  const label =
    mode === 'completed'
      ? minutes < 1
        ? t(completedJustNowKey(context))
        : t(completedLabelKey(context), {
            time: formatDurationMinutes(minutes, t),
          })
      : formatElapsedSince(minutes, t);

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
