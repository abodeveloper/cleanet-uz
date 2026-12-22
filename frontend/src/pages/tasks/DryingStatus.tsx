import { Wind } from 'lucide-react';
import { useMinuteNow } from '@/hooks/useMinuteNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { dryingState } from './drying-state';
import { DryingTimeButton, type DryingTimeItem } from './DryingTime';

/**
 * Quritish haqida hammasi BITTA blokda: quriyaptimi, qaysi soatda quriydi, qancha
 * o'tdi — va o'sha vaqtni o'zgartirish. Alohida «Qurish vaqti» qatori ham bor edi:
 * bir fakt kartada ikki marta turardi.
 */
export function DryingStatus({
  item,
  usualMinutes,
}: {
  item: DryingTimeItem;
  /** Buyum turining odatdagi vaqti. */
  usualMinutes?: number | null;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  // Vaqtni tsex xodimi va rahbar o'zgartiradi (server ham shunday).
  const canEdit = ['washer', 'packager', 'company_admin'].includes(useAuthStore((s) => s.user?.role) ?? '');
  const now = useMinuteNow(Boolean(item.washedAt && item.dryReadyAt));
  const state = dryingState(item.washedAt, item.dryReadyAt, now);
  const usual = usualMinutes === undefined ? state?.usual : usualMinutes;
  const pct = state ? Math.min(100, Math.round((state.passed / Math.max(state.usual, 1)) * 100)) : 0;
  return (
    <div className={cn('rounded-xl p-3 text-sm', state?.ready ? 'bg-primary/10' : 'bg-muted/60')}>
      <div className="flex items-center gap-3">
        <Wind className={cn('size-5 shrink-0', state?.ready ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">
            {t(state?.ready ? 'tasks.drying.ready' : 'tasks.drying.drying')}
          </p>
          <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
            {state
              ? state.ready
                ? t('tasks.drying.readyHint')
                : t('tasks.drying.readyAt', { time: formatDateTime(item.dryReadyAt!) })
              : t('tasks.drying.timeNotSet')}
          </p>
        </div>
        {canEdit ? <DryingTimeButton item={item} /> : null}
      </div>
      {state ? (
        <>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-border/70" aria-hidden>
            <div
              className={cn('h-full rounded-full', state.ready ? 'bg-primary' : 'bg-muted-foreground/50')}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
            <span>{t('tasks.drying.passed', { time: formatDurationMinutes(state.passed, t) })}</span>
            {/* Qaysi soatda qurishi tepada — bu yerda faqat turning odatdagi vaqti, solishtirish uchun. */}
            {usual ? <span>{t('tasks.drying.usual', { time: formatDurationMinutes(usual, t) })}</span> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
