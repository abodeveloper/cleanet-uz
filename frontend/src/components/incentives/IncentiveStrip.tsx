import { Link } from 'react-router-dom';
import { ChevronRight, Target, Trophy } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { goalSummary, useIncentiveProgress, type IncentiveProgress } from '@/modules/incentives';

/**
 * Ish navbatidagi rag'bat LENTASI — har reja bitta ixcham qator: nomi,
 * ingichka progress chizig'i, keyingi maqsadgacha qancha qolgani va summa.
 *
 * Navbat sahifasi — xodimning asosiy ish joyi (kuniga o'nlab marta
 * ochiladi). Ilgari u yerda ikkita to'liq rag'bat kartasi turardi va
 * navbatning o'zi ekrandan pastga surilib ketardi. Motivatsiya ko'z
 * oldida qoladi, lekin ishga xalaqit bermaydi; batafsili — «Natijalarim →
 * Rag'bat». Faol reja bo'lmasa — umuman yo'q.
 */
export function IncentiveStrip({
  metrics,
  className,
}: {
  metrics?: IncentiveProgress['metric'][];
  className?: string;
}) {
  const { data } = useIncentiveProgress();
  const rows = (data ?? []).filter(
    (r) => r.eligible && (!metrics || metrics.includes(r.metric)),
  );
  if (!rows.length) return null;
  return (
    <Card className={cn('overflow-hidden', className)}>
      <div className="divide-y divide-border/60 sm:grid sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        {rows.map((p) => (
          <StripRow key={p.ruleId} progress={p} />
        ))}
      </div>
    </Card>
  );
}

function StripRow({ progress: p }: { progress: IncentiveProgress }) {
  const { t } = useTranslation();
  const unit = p.unit === 'sqm' ? 'm²' : t('myToday.orders');
  const g = goalSummary(p);
  const reached = !!p.reached;
  return (
    <Link
      to="/my-work?view=incentives"
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-lg',
          reached
            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            : 'bg-primary/10 text-primary',
        )}
      >
        {reached ? <Trophy className="size-4" /> : <Target className="size-4" />}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 text-sm font-medium">{p.name}</span>
          <span
            className={cn(
              'shrink-0 text-sm font-semibold tabular-nums',
              p.selfEstimate > 0 && 'text-emerald-700 dark:text-emerald-400',
            )}
          >
            {formatMoney(p.selfEstimate)}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full', reached ? 'bg-emerald-500' : 'bg-primary')}
            style={{ width: `${Math.max(2, g.ratio * 100)}%` }}
          />
        </div>
        {/* Kesilmaydi: gapning oxiri — «yana 4 m²» — eng kerakli qismi. */}
        <p className="text-xs text-muted-foreground">
          {g.next != null
            ? t(g.team ? 'myToday.goalTeam' : 'myToday.goalSelf', {
                done: formatNumber(g.done),
                goal: formatNumber(g.next),
                unit,
                left: formatNumber(g.left),
              })
            : t('myToday.goalTop')}
        </p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
