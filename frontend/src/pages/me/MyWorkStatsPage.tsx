import { useState } from 'react';
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Package,
  Ruler,
  Scale,
  ShieldCheck,
  Truck,
  Boxes,
  ShieldAlert,
} from 'lucide-react';
import {
  PageHeader,
  LoadingState,
  DateRangeActiveBanner,
} from '@/components/common';
import {
  DateRangeFilter,
  type DateRangeValue,
} from '@/components/common/DateRangeFilter';
import { MetricCard, SectionHeading, WorkCountShareValue } from '@/pages/dashboard/_components';
import { GrowthPill } from '@/components/charts';
import {
  WorkerProductivityCharts,
  WorkerScorecard,
  WorkerServiceBreakdown,
  WorkerRewashLines,
  WorkerWorkLinesDialog,
  type WorkLinesFilter,
} from '@/components/reports';
import { useMyWorkforceDetail } from '@/modules/reports';
import { useTranslation, useFormatDate } from '@/i18n';

/** 20.0 → 20, 1.80 → 1.8 — kartalarda bir xil raqam ko‘rinishi. */
function formatMetricAvg(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0';
  return String(Number(n.toFixed(2)));
}

/** Ish statistikasi — hajm, KPI, kunlik, xizmat va manba. */
export function MyWorkStatsPage() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const [range, setRange] = useState<DateRangeValue>({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: '',
  });
  const [linesFilter, setLinesFilter] = useState<WorkLinesFilter>(null);

  const workforce = useMyWorkforceDetail(range);
  const data = workforce.data;
  const isProduction = data?.role === 'washer' || data?.role === 'packager';
  const isDriver = data?.role === 'driver';

  // Oldingi davrda ish bo'lmasa backend barcha foizlarni null qaytaradi —
  // "pill" chizilmaydi, shuning uchun sababini matn bilan aytamiz.
  const hasGrowth = [
    data?.workCountGrowth,
    data?.totalMeasureGrowth,
    data?.activeDaysGrowth,
    data?.avgPerDayGrowth,
    data?.rewashRateGrowth,
    data?.pickupCountGrowth,
    data?.deliveryCountGrowth,
  ].some((v) => v != null);

  const scorecard = data?.scorecard;
  const prod =
    scorecard && (scorecard.kind === 'washer' || scorecard.kind === 'packager')
      ? scorecard
      : null;
  const measureSqm = prod
    ? Number(prod.measureSqm)
    : Number(data?.totalMeasure ?? 0);
  const measureKg = prod ? Number(prod.measureKg) : 0;
  const measurePiece = prod ? Number(prod.measurePiece ?? 0) : 0;
  const returnedCount = prod?.itemsReturned ?? data?.returnedCount ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('nav.myStats')}
        description={t('myStats.description')}
        icon={Activity}
        action={
          <DateRangeFilter value={range} onChange={setRange} variant="solid" />
        }
      />

      <DateRangeActiveBanner
        value={range}
        onClear={() => setRange({ period: '', dateFrom: '', dateTo: '' })}
        className="mb-4"
      />

      {workforce.isLoading || !data ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            <div>
              <SectionHeading>{t('myReports.sectionStats')}</SectionHeading>
              {data.prevFrom && data.prevTo ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {t(
                    hasGrowth ? 'myStats.vsPrevPeriod' : 'myStats.noPrevData',
                    {
                      from: formatDate(data.prevFrom),
                      to: formatDate(data.prevTo),
                    },
                  )}
                </p>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {isDriver ? (
                <>
                  <MetricCard
                    label={t('dashboard.myStats.pickups')}
                    value={data.pickupCount}
                    icon={Package}
                    tone="blue"
                    sub={<GrowthPill value={data.pickupCountGrowth} />}
                  />
                  <MetricCard
                    label={t('dashboard.myStats.deliveries')}
                    value={data.deliveryCount}
                    icon={Truck}
                    tone="teal"
                    sub={<GrowthPill value={data.deliveryCountGrowth} />}
                  />
                  <MetricCard
                    label={t('reports.workforce.compareTrips')}
                    value={data.pickupCount + data.deliveryCount}
                    icon={CheckCircle2}
                    tone="green"
                  />
                  <MetricCard
                    label={t('reports.workforce.activeDays')}
                    value={data.activeDays}
                    icon={CalendarDays}
                    tone="violet"
                    sub={<GrowthPill value={data.activeDaysGrowth} />}
                  />
                </>
              ) : isProduction ? (
                <>
                  <MetricCard
                    label={t('dashboard.myStats.doneThisMonth')}
                    value={
                      <WorkCountShareValue
                        count={prod?.itemsCounted ?? 0}
                        share={prod?.workShare ?? data.workCount}
                      />
                    }
                    icon={CheckCircle2}
                    tone="green"
                    sub={t('myReports.avgPerDaySub', {
                      value: formatMetricAvg(data.avgPerDay),
                    })}
                    hint={
                      data.role === 'packager'
                        ? t('reports.workforce.hintWorkPackager')
                        : t('reports.workforce.hintWorkWasher')
                    }
                  />
                  <MetricCard
                    label={t('reports.workforce.measureSqm')}
                    value={formatMetricAvg(measureSqm)}
                    icon={Ruler}
                    tone="blue"
                    sub={t('myReports.avgPerDaySub', {
                      value: formatMetricAvg(prod?.avgSqmPerDay ?? 0),
                    })}
                    hint={t('reports.workforce.hintMeasureSqm')}
                  />
                  <MetricCard
                    label={t('reports.workforce.measureKg')}
                    value={formatMetricAvg(measureKg)}
                    icon={Scale}
                    tone="teal"
                    sub={t('myReports.avgPerDaySub', {
                      value: formatMetricAvg(prod?.avgKgPerDay ?? 0),
                    })}
                    hint={t('reports.workforce.hintMeasureKg')}
                  />
                  <MetricCard
                    label={t('reports.workforce.measurePiece')}
                    value={formatMetricAvg(measurePiece)}
                    icon={Boxes}
                    tone="blue"
                    sub={t('myReports.avgPerDaySub', {
                      value: formatMetricAvg(prod?.avgPiecePerDay ?? 0),
                    })}
                    hint={t('reports.workforce.hintMeasurePiece')}
                  />
                  <MetricCard
                    label={t('dashboard.myStats.quality')}
                    value={`${formatMetricAvg(data.rewashRate)}%`}
                    icon={ShieldCheck}
                    tone="violet"
                    sub={t('reports.workforce.returnedCount', {
                      count: returnedCount,
                    })}
                    hint={t('reports.workforce.hintRewash')}
                    onClick={
                      returnedCount > 0
                        ? () => setLinesFilter({ rewash: true })
                        : undefined
                    }
                  />
                  <MetricCard
                    label={t('reports.workforce.activeDays')}
                    value={data.activeDays}
                    icon={CalendarDays}
                    tone="amber"
                    sub={t('reports.workforce.activeDaysSub', {
                      count: data.activeDays,
                    })}
                  />
                  {prod?.topWorkService ? (
                    <MetricCard
                      label={t('reports.workforce.topWorkService')}
                      value={prod.topWorkService.serviceName}
                      icon={Package}
                      tone="amber"
                      sub={t('reports.workforce.topWorkServiceSub', {
                        count: prod.topWorkService.count,
                      })}
                      hint={t('reports.workforce.hintTopWorkService')}
                    />
                  ) : null}
                  {prod?.topRewashService ? (
                    <MetricCard
                      label={t('reports.workforce.topRewashService')}
                      value={prod.topRewashService.serviceName}
                      icon={ShieldAlert}
                      tone="violet"
                      sub={t('reports.workforce.topRewashServiceSub', {
                        count: prod.topRewashService.count,
                      })}
                      hint={t('reports.workforce.hintTopRewashService')}
                      onClick={() =>
                        setLinesFilter({
                          rewash: true,
                          serviceId: prod.topRewashService!.serviceId,
                        })
                      }
                    />
                  ) : null}
                </>
              ) : (
                <>
                  <MetricCard
                    label={t('reports.workforce.activeDays')}
                    value={data.activeDays}
                    icon={CalendarDays}
                    tone="violet"
                    sub={<GrowthPill value={data.activeDaysGrowth} />}
                  />
                  <MetricCard
                    label={t('dashboard.myStats.doneThisMonth')}
                    value={data.workCount}
                    icon={CheckCircle2}
                    tone="green"
                    sub={<GrowthPill value={data.workCountGrowth} />}
                  />
                </>
              )}
            </div>
          </div>

          {/* Yuvuvchi/qadoqlovchida davr kartalari bilan bir xil — takrorlamaymiz.
              Operator/haydovchi uchun scorecard boshqa KPI beradi. */}
          {!isProduction ? (
            <WorkerScorecard scorecard={data.scorecard} />
          ) : null}

          {isProduction ? (
            <WorkerProductivityCharts
              dailyTrend={data.dailyTrend}
              dailyMeasureByService={data.dailyMeasureByService}
              dailySqmByService={data.dailySqmByService}
              rewashReasons={data.rewashReasons}
              showMeasures
              workerId="me"
              range={range}
            />
          ) : null}

          <WorkerServiceBreakdown
            rows={data.serviceBreakdown}
            workerId="me"
            range={range}
          />

          {isProduction ? (
            <WorkerRewashLines workerId="me" range={range} />
          ) : null}

          <WorkerWorkLinesDialog
            open={!!linesFilter}
            onOpenChange={(open) => {
              if (!open) setLinesFilter(null);
            }}
            workerId="me"
            range={range}
            filter={linesFilter}
          />
        </div>
      )}
    </div>
  );
}
