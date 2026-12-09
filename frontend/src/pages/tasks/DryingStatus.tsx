import { useEffect, useState } from 'react';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { dryingState } from './drying-state';

/** Daqiqada bir yangilanadigan «hozir» — karta ochiq turganda vaqt yursin. */
function useNow(enabled: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [enabled]);
  return now;
}

/** Qadoqlovchi kartasidagi «Quriyapti · 1 soat 20 daqiqa o'tdi · odatda 6 soat». */
export function DryingStatus({ washedAt, dryReadyAt }: { washedAt?: string | null; dryReadyAt?: string | null }) {
  const { t } = useTranslation();
  const now = useNow(Boolean(washedAt && dryReadyAt));
  const state = dryingState(washedAt, dryReadyAt, now);
  if (!state) return null;
  const pct = Math.min(100, Math.round((state.passed / Math.max(state.usual, 1)) * 100));
  return (
    <div className={cn('rounded-lg px-3 py-2.5 text-sm', state.ready ? 'bg-primary/10' : 'bg-muted/60')}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className={cn('font-medium', state.ready && 'text-primary')}>
          {t(state.ready ? 'tasks.drying.ready' : 'tasks.drying.drying')}
        </span>
        <span>{t('tasks.drying.passed', { time: formatDurationMinutes(state.passed, t) })}</span>
        <span className="ml-auto text-xs text-muted-foreground">
          {t('tasks.drying.usual', { time: formatDurationMinutes(state.usual, t) })}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border/70" aria-hidden>
        <div
          className={cn('h-full rounded-full', state.ready ? 'bg-primary' : 'bg-muted-foreground/50')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
