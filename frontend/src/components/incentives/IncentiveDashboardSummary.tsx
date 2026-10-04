import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  goalReachedCount,
  measuredOf,
  periodEstimate,
  progressRatio,
  useIncentiveProgress,
  useIncentiveT,
  type IncentiveProgress,
} from '@/modules/incentives';
import { METRIC_ICON } from './incentive-icons';
import { useIncentivePeriodName } from './period-name';

/**
 * Rahbarning bosh sahifasidagi rag'bat XULOSASI — kuzatuv, ish navbati emas.
 *
 * Ilgari rahbarga xodimning kartasi (`IncentiveProgressCard`) chizilardi:
 * har qoida katta karta bo'lib, «Moliya» dan TEPADA turardi va 3–4 qoidada
 * bugungi tushum ekrandan surilib ketardi. Rahbarning savoli boshqa —
 * «rejalar ketyaptimi va bu menga qanchaga tushadi?» — shuning uchun bu
 * yerda har qoida BITTA qator (holat + taxminiy summa). Sarlavhada jami
 * summa ATAYLAB yo'q — foydalanuvchi: «qatorlardagi natijalar yetadi».
 * Tafsilot — `/incentives/:id`.
 * Faol qoida bo'lmasa blok chizilmaydi.
 */
export function IncentiveDashboardSummary({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { data } = useIncentiveProgress();
  const rows = data ?? [];
  if (!rows.length) return null;

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold text-muted-foreground">
          {t('incentives.dashboard.title')}
        </h3>
        <Link
          to="/incentives"
          className="inline-flex items-center gap-0.5 text-sm font-medium text-primary hover:underline"
        >
          {t('incentives.dashboard.all')}
          <ChevronRight className="size-4" />
        </Link>
      </div>
      <Card className="divide-y divide-border/60 overflow-hidden p-0 dark:divide-white/10">
        {rows.map((p) => (
          <SummaryRow key={p.ruleId} progress={p} />
        ))}
      </Card>
    </div>
  );
}

function SummaryRow({ progress: p }: { progress: IncentiveProgress }) {
  const t = useIncentiveT(p.unit);
  const periodName = useIncentivePeriodName();
  const Icon = METRIC_ICON[p.metric];
  const team = p.scope !== 'individual';
  const unit = t(`incentives.unit.${p.unit}`);
  const estimate = periodEstimate(p);
  const goal = goalReachedCount(p);
  const target = p.next?.threshold ?? p.reached?.threshold ?? 0;
  const done = team ? !!p.reached : goal.reached > 0;
  // Jamoada — hajm keyingi pog'onagacha, shaxsiyda — yetgan xodimlar ulushi.
  const ratio = team ? progressRatio(p) : goal.count ? goal.reached / goal.count : 0;
  const status = team
    ? `${formatNumber(measuredOf(p))} / ${formatNumber(target)} ${unit}`
    : goal.count
      ? t('incentives.page.reachedShort', goal)
      : t('incentives.page.noWork');

  return (
    <Link
      to={`/incentives/${p.ruleId}`}
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors hover:bg-muted/40 sm:grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1fr)_7rem] dark:hover:bg-white/4"
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-xl',
          done
            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
            : 'bg-primary/10 text-primary',
        )}
      >
        <Icon className="size-4.5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{p.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {t(`incentives.today.titles.${p.period}`)}
          {p.period === 'day' ? null : ` · ${periodName(p.periodFrom, p.period, false)}`}
        </p>
      </div>
      <div className="col-span-3 col-start-1 row-start-2 min-w-0 space-y-1 sm:col-span-1 sm:col-start-3 sm:row-start-1">
        <p className="text-xs font-medium tabular-nums text-muted-foreground">{status}</p>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted dark:bg-white/10">
          <div
            className={cn('h-full rounded-full', done ? 'bg-emerald-500' : 'bg-primary')}
            style={{ width: `${Math.round(ratio * 100)}%` }}
          />
        </div>
      </div>
      <span
        className={cn(
          'col-start-3 row-start-1 text-right text-sm font-bold tabular-nums sm:col-start-4',
          estimate > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground',
        )}
      >
        {estimate > 0 ? `≈ +${formatNumber(estimate)}` : '—'}
      </span>
    </Link>
  );
}
