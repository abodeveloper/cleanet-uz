import { useState } from 'react';
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Coins,
  HandCoins,
  Package,
  PhoneCall,
  Receipt,
  Ruler,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Timer,
  Truck,
  Boxes,
  ShieldAlert,
  Wallet,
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
  OperatorProductivityCharts,
  DriverProductivityCharts,
  type WorkLinesFilter,
} from '@/components/reports';
import { useMyWorkforceDetail } from '@/modules/reports';
import { useTranslation, useFormatDate } from '@/i18n';
import { formatMoney } from '@/lib/utils';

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
  const isOperator = data?.role === 'operator';
  const operatorScorecard =
    data?.scorecard?.kind === 'operator' ? data.scorecard : null;
  const driverScorecard =
    data?.scorecard?.kind === 'driver' ? data.scorecard : null;
  const operatorActiveOrders = operatorScorecard
    ? Math.max(
        0,
        operatorScorecard.ordersCreated - operatorScorecard.ordersCancelled,
      )
    : 0;
  const operatorAvgPayPerOrder =
    operatorActiveOrders > 0
      ? Number(data?.variableAmount ?? 0) / operatorActiveOrders
      : 0;
  const driverTrips = driverScorecard
    ? driverScorecard.pickups + driverScorecard.deliveries
    : 0;
  const driverAvgPayPerTrip =
    driverTrips > 0 ? Number(data?.variableAmount ?? 0) / driverTrips : 0;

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
    data?.ordersCreatedGrowth,
    data?.revenueGrowth,
    data?.conversionRateGrowth,
    data?.cancelRateGrowth,
    data?.earnedGrowth,
    data?.cashCollectedGrowth,
    data?.onTimeRateGrowth,
    data?.tripsGrowth,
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
                      currentFrom: formatDate(data.from),
                      currentTo: formatDate(data.to),
                      from: formatDate(data.prevFrom),
                      to: formatDate(data.prevTo),
                    },
                  )}
                </p>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {isDriver && driverScorecard ? (
                <>
                  <MetricCard
                    label={t('myReports.earned')}
                    value={formatMoney(data.earned)}
                    icon={Coins}
                    tone="green"
                    hint={t('myReports.earnedHint')}
                    sub={<GrowthPill value={data.earnedGrowth} />}
                  />
                  <MetricCard
                    label={t('myReports.driverAvgPayPerTrip')}
                    value={formatMoney(driverAvgPayPerTrip)}
                    icon={HandCoins}
                    tone="teal"
                    hint={t('myReports.driverAvgPayPerTripHint')}
                    sub={t('myReports.driverAvgPayPerTripSub', {
                      count: driverTrips,
                    })}
                  />
                  <MetricCard
                    label={t('dashboard.myStats.pickups')}
                    value={driverScorecard.pickups}
                    icon={Package}
                    tone="blue"
                    hint={t('reports.workforce.hintPickups')}
                    sub={
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {driverScorecard.pickupOnTimeRate != null ? (
                          <span>
                            {t('reports.workforce.pickupOnTimeSub', {
                              rate: driverScorecard.pickupOnTimeRate,
                            })}
                          </span>
                        ) : null}
                        <GrowthPill value={data.pickupCountGrowth} />
                      </div>
                    }
                  />
                  <MetricCard
                    label={t('dashboard.myStats.deliveries')}
                    value={driverScorecard.deliveries}
                    icon={Truck}
                    tone="teal"
                    hint={t('reports.workforce.hintDeliveries')}
                    sub={<GrowthPill value={data.deliveryCountGrowth} />}
                  />
                  <MetricCard
                    label={t('reports.orders.onTimeRate')}
                    value={
                      driverScorecard.onTimeRate != null
                        ? `${driverScorecard.onTimeRate}%`
                        : t('reports.hints.na')
                    }
                    icon={Timer}
                    tone="green"
                    hint={t('reports.hints.onTimeRate')}
                    sub={<GrowthPill value={data.onTimeRateGrowth} />}
                  />
                  <MetricCard
                    label={t('reports.workforce.cashCollected')}
                    value={formatMoney(driverScorecard.cashCollected)}
                    icon={Wallet}
                    tone="violet"
                    hint={t('reports.workforce.hintCash')}
                    sub={
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {t('reports.workforce.cashPaymentsSub', {
                            count: driverScorecard.cashPayments,
                          })}
                        </span>
                        <GrowthPill value={data.cashCollectedGrowth} />
                      </div>
                    }
                  />
                  <MetricCard
                    label={t('reports.workforce.activeDays')}
                    value={driverScorecard.activeDays}
                    icon={CalendarDays}
                    tone="violet"
                    sub={
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {t('reports.workforce.activeDaysSub', {
                            count: driverScorecard.activeDays,
                          })}
                        </span>
                        <GrowthPill value={data.activeDaysGrowth} />
                      </div>
                    }
                  />
                  <MetricCard
                    label={t('myReports.driverAvgTripsPerDay')}
                    value={driverScorecard.avgPerDay}
                    icon={CheckCircle2}
                    tone="blue"
                    sub={
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {t('reports.workforce.compareTrips')}: {driverTrips}
                        </span>
                        <GrowthPill value={data.avgPerDayGrowth} />
                      </div>
                    }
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
              ) : isOperator && operatorScorecard ? (
                <>
                  <MetricCard
                    label={t('myReports.earned')}
                    value={formatMoney(data.earned)}
                    icon={Coins}
                    tone="green"
                    hint={t('myReports.earnedHint')}
                    sub={<GrowthPill value={data.earnedGrowth} />}
                  />
                  <MetricCard
                    label={t('myReports.operatorAvgPayPerOrder')}
                    value={formatMoney(operatorAvgPayPerOrder)}
                    icon={HandCoins}
                    tone="teal"
                    hint={t('myReports.operatorAvgPayPerOrderHint')}
                    sub={t('myReports.operatorAvgPayPerOrderSub', {
                      count: operatorActiveOrders,
                    })}
                  />
                  <MetricCard
                    label={t('reports.orders.created')}
                    value={operatorScorecard.ordersCreated}
                    icon={ShoppingBag}
                    tone="blue"
                    sub={
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {t('reports.workforce.cancelledSub', {
                            count: operatorScorecard.ordersCancelled,
                          })}
                        </span>
                        <GrowthPill value={data.ordersCreatedGrowth} />
                      </div>
                    }
                    hint={t('reports.workforce.hintOrders')}
                  />
                  <MetricCard
                    label={t('reports.customers.conversion')}
                    value={
                      operatorScorecard.conversionRate != null
                        ? `${operatorScorecard.conversionRate}%`
                        : t('reports.hints.na')
                    }
                    icon={PhoneCall}
                    tone="violet"
                    sub={
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {t('reports.customers.conversionSub', {
                            converted: operatorScorecard.conversions,
                            total: operatorScorecard.followUps,
                          })}
                        </span>
                        <GrowthPill value={data.conversionRateGrowth} />
                      </div>
                    }
                  />
                  <MetricCard
                    label={t('reports.workforce.cancelRate')}
                    value={`${operatorScorecard.cancelRate}%`}
                    icon={Receipt}
                    tone="amber"
                    hint={t('reports.workforce.hintCancel')}
                    sub={
                      <GrowthPill value={data.cancelRateGrowth} invert />
                    }
                  />
                  <MetricCard
                    label={t('reports.workforce.activeDays')}
                    value={operatorScorecard.activeDays}
                    icon={CalendarDays}
                    tone="violet"
                    sub={
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {t('reports.workforce.activeDaysSub', {
                            count: operatorScorecard.activeDays,
                          })}
                        </span>
                        <GrowthPill value={data.activeDaysGrowth} />
                      </div>
                    }
                  />
                  <MetricCard
                    label={t('reports.workforce.avgPerDayLabel')}
                    value={operatorScorecard.avgPerDay}
                    icon={CheckCircle2}
                    tone="blue"
                    sub={
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {t('myReports.avgPerDaySub', {
                            value: operatorScorecard.avgPerDay,
                          })}
                        </span>
                        <GrowthPill value={data.avgPerDayGrowth} />
                      </div>
                    }
                  />
                  <MetricCard
                    label={t('myReports.operatorCallsTotal')}
                    value={operatorScorecard.callsTotal}
                    icon={PhoneCall}
                    tone="teal"
                    sub={t('myReports.operatorCallsSub', {
                      count: operatorScorecard.followUps,
                    })}
                  />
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

          {/* Yuvuvchi/qadoqlovchi/operator/haydovchi — yuqoridagi kartalar yetarli. */}
          {!isProduction && !isOperator && !isDriver ? (
            <WorkerScorecard scorecard={data.scorecard} />
          ) : null}

          {isOperator && operatorScorecard ? (
            <div className="space-y-3">
              <SectionHeading>{t('myReports.sectionWork')}</SectionHeading>
              <OperatorProductivityCharts
                dailyTrend={data.dailyTrend}
                scorecard={operatorScorecard}
                workerId="me"
                range={range}
              />
            </div>
          ) : null}

          {isDriver && driverScorecard ? (
            <div className="space-y-3">
              <SectionHeading>{t('myReports.sectionWork')}</SectionHeading>
              <DriverProductivityCharts
                dailyTrend={data.dailyTrend}
                scorecard={driverScorecard}
                workerId="me"
                range={range}
              />
            </div>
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

          {isProduction ? (
            <WorkerServiceBreakdown
              rows={data.serviceBreakdown}
              workerId="me"
              range={range}
            />
          ) : null}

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
