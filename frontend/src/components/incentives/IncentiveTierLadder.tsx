import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  tierLadder,
  tierLines,
  useIncentiveT,
  type IncentiveTier,
  type IncentiveUnit,
} from '@/modules/incentives';

/**
 * Pog'onalar ro'yxati — kuzatuvchi kartasi va qoida tafsiloti uchun
 * (xodimning o'z kartasida — `IncentiveMilestoneTrack`). Summa «+» siz:
 * yonma-yon «+50 000», «+100 000» qo'shiladigan mukofotdek o'qilardi.
 */
export function IncentiveTierLadder({
  tiers,
  scope,
  rewardKind,
  unit,
  measured = -1,
  className,
}: {
  tiers: IncentiveTier[];
  scope: string;
  rewardKind: string;
  unit: IncentiveUnit;
  /** O'lchangan hajm — yetilgan pog'onalar ✓ bilan. `-1` — belgisiz (kuzatuvchi, shartlar). */
  measured?: number;
  className?: string;
}) {
  const t = useIncentiveT(unit);
  const rows = tierLadder(tiers, measured);
  const lines = tierLines(t, scope, rewardKind, tiers);
  const marked = measured >= 0;
  return (
    <div className={cn('space-y-1.5', className)}>
      <ul className="space-y-1">
        {rows.map((row, i) => (
          <li key={row.threshold} className="flex items-start gap-2 text-sm">
            {marked ? (
              <span
                className={cn(
                  'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full',
                  row.reached
                    ? 'bg-emerald-500 text-white'
                    : 'ring-1 ring-inset ring-muted-foreground/40',
                )}
              >
                {row.reached ? <Check className="size-3" strokeWidth={3} /> : null}
              </span>
            ) : (
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/50" />
            )}
            <span
              className={cn(
                'tabular-nums',
                row.reached
                  ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                  : 'text-foreground',
              )}
            >
              {lines[i]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
