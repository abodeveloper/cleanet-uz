import type { ReactNode } from 'react';
import { dictFor, useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useTasksSummary } from '@/modules/orders';
import {
  formatQualityScore,
  formatRewashRateOneDecimal,
  formatWorkerMeasureBreakdown,
  formatWorkShareCount,
  payPeriodLabel,
  useMyPayPeriod,
  useMyPayrollSummary,
} from '@/modules/payroll';
import { HomeHeading } from './HomeHeading';
import { MetricHint } from './MetricHint';
import { MyTodayCard } from './MyTodayCard';

const EMPTY = '—';

/**
 * Xodimning o'z natijasi bitta kartada: bugun, joriy to'lov davri, rag'bat va
 * qayta yuvish. Ilgari uch joyda alohida kartalar edi (maket A, 2026-12-22).
 */
export function MyResultCard({ job }: { job: 'wash' | 'pack' | 'work' }) {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const { period, range } = useMyPayPeriod();
  const { data } = useMyPayrollSummary(range?.from ?? '', range?.to ?? '');
  const tasks = useTasksSummary(job !== 'work').data;
  const rewash = data ? Number(data.rewashRate) : null;
  const span = period ? payPeriodLabel(period, dictFor(locale).date.months, locale === 'en') : null;
  const units = { sqMeter: t('services.units.sqMeter'), piece: t('services.units.piece'), kg: t('services.units.kg') };
  return (
    <section className="space-y-2.5">
      <HomeHeading link={{ to: '/my-account', label: t('nav.myAccount') }}>{t('workerHome.result')}</HomeHeading>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
        <dl className="grid grid-cols-2 [&>*:nth-child(even)]:border-l [&>*:nth-child(n+3)]:border-t [&>*]:border-divider max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          {job === 'work' ? null : (
            <Fact
              label={t(job === 'wash' ? 'dashboard.metric.washedToday' : 'dashboard.metric.packagedToday')}
              hint={t(job === 'wash' ? 'dashboard.metricHints.washedToday' : 'dashboard.metricHints.packagedToday')}
              value={tasks ? t('linePage.status.pieces', { count: tasks.doneToday ?? 0 }) : EMPTY}
              sub={tasks ? t('workerHome.allTime', { count: tasks.doneItems ?? 0 }) : null}
            />
          )}
          <Fact
            label={t('dashboard.myStats.estEarnings')}
            hint={t('dashboard.myStatsHints.estEarnings')}
            value={data ? formatMoney(data.earned) : EMPTY}
            sub={span}
          />
          <Fact
            label={t('dashboard.myStats.doneThisMonth')}
            hint={t('dashboard.myStatsHints.doneThisMonth')}
            value={data ? formatWorkShareCount(data.workCount) : EMPTY}
            sub={data && Number(data.workCount) ? formatWorkerMeasureBreakdown(data, units) : null}
          />
          <Fact
            label={t('dashboard.myStats.quality')}
            hint={t('dashboard.myStatsHints.quality')}
            value={data ? formatQualityScore(rewash) : EMPTY}
            sub={rewash === null ? null : t('dashboard.myStats.rewashRateSub', { rate: formatRewashRateOneDecimal(rewash) })}
          />
        </dl>
        <MyTodayCard bare />
      </div>
    </section>
  );
}

function Fact({ label, hint, value, sub }: { label: string; hint: string; value: string; sub: ReactNode }) {
  return (
    <div className="min-w-0 p-3.5 sm:p-4">
      <dt className="flex items-center gap-1 text-[13px] leading-snug text-muted-foreground">
        {label}
        <MetricHint text={hint} />
      </dt>
      <dd className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums">{value}</dd>
      {sub ? <dd className="mt-0.5 break-words text-[13px] leading-snug text-muted-foreground">{sub}</dd> : null}
    </div>
  );
}
