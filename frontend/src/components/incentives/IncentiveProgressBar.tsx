import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  progressMarkers,
  progressRatio,
  type IncentiveProgress,
} from '@/modules/incentives';

/**
 * Jamoa hajmi chizig'i — keyingi pog'onagacha, ichida o'tilgan chegaralar
 * belgisi bilan (xodim kartasi va rahbarning «Bugun» bloki ulashadi).
 */
export function IncentiveProgressBar({ progress: p }: { progress: IncentiveProgress }) {
  const reached = !!p.reached;
  const markers = progressMarkers(p);
  return (
    <div className={cn(markers.length && 'pb-4')}>
      <div className="relative">
        <div className="h-2.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              reached ? 'bg-emerald-500' : 'bg-primary',
            )}
            style={{ width: `${Math.round(progressRatio(p) * 100)}%` }}
          />
        </div>
        {markers.map((m) => (
          <span
            key={m.threshold}
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${m.position * 100}%` }}
          >
            <span className="h-2.5 w-0.5 bg-background" />
            <span
              className={cn(
                'mt-0.5 text-[10px] font-medium tabular-nums leading-none',
                m.hit ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground',
              )}
            >
              {formatNumber(m.threshold)}
            </span>
          </span>
        ))}
        {/* Maqsad — chiziq oxirida: «460 / 600» ning 600 i qayerda ekani ko'rinsin. */}
        {markers.length ? (
          <span className="absolute right-0 top-3.5 text-[10px] font-medium tabular-nums leading-none text-muted-foreground">
            {formatNumber(p.next?.threshold ?? p.reached?.threshold ?? 0)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
