import { useState } from 'react';
import {
  CalendarDays,
  Coins,
  Gift,
  TriangleAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { MetricCard, SectionHeading } from '@/pages/dashboard/_components';
import { GrowthPill } from '@/components/charts';
import { WorkerPayBreakdown } from '@/components/payroll/WorkerPayBreakdown';
import { WorkerScorecard } from '@/components/reports/WorkerScorecard';
import { WorkerProductivityCharts } from '@/components/reports/WorkerProductivityCharts';
import { WorkerSourceOrders } from '@/components/reports/WorkerSourceOrders';
import { WorkerServiceBreakdown } from '@/components/reports/WorkerServiceBreakdown';
import { WorkerRewashLines } from '@/components/reports/WorkerRewashLines';
import {
  WorkerWorkLinesDialog,
  type WorkLinesFilter,
} from '@/components/reports/WorkerWorkLinesDialog';
import { OperatorProductivityCharts } from '@/components/reports/OperatorProductivityCharts';
import { DriverProductivityCharts } from '@/components/reports/DriverProductivityCharts';
import type {
  DateRangeParams,
  WorkforceDetail,
} from '@/modules/reports';
import { formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';

/**
 * Xodim statistikasi — /my-stats va /reports/workforce/:id uchun bir xil kontent.
 */
export function WorkerDetailStats({
  data,
  range,
  workerId,
  linkOrders = true,
}: {
  data: WorkforceDetail;
  range: DateRangeParams;
  /** Admin UUID yoki 'me'. */
  workerId: string | 'me';
  linkOrders?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const [linesFilter, setLinesFilter] = useState<WorkLinesFilter>(null);

  const isProduction =
    data.role === 'washer' ||
    data.role === 'packager' ||
    data.role === 'on_site_washer';
  const rewashVariant =
    data.role === 'on_site_washer' ? 'on_site' : 'workshop';
  const operatorScorecard =
    data.scorecard?.kind === 'operator' ? data.scorecard : null;
  const driverScorecard =
    data.scorecard?.kind === 'driver' ? data.scorecard : null;

  const growth = {
    workCountGrowth: data.workCountGrowth,
    totalMeasureGrowth: data.totalMeasureGrowth,
    activeDaysGrowth: data.activeDaysGrowth,
    avgPerDayGrowth: data.avgPerDayGrowth,
    rewashRateGrowth: data.rewashRateGrowth,
    pickupCountGrowth: data.pickupCountGrowth,
    deliveryCountGrowth: data.deliveryCountGrowth,
    ordersCreatedGrowth: data.ordersCreatedGrowth,
    revenueGrowth: data.revenueGrowth,
    conversionRateGrowth: data.conversionRateGrowth,
    cancelRateGrowth: data.cancelRateGrowth,
    cashCollectedGrowth: data.cashCollectedGrowth,
    onTimeRateGrowth: data.onTimeRateGrowth,
    tripsGrowth: data.tripsGrowth,
  };

  const hasGrowth =
    data.earnedGrowth != null ||
    Object.values(growth).some((v) => v != null);

  return (
    <div className="space-y-8">
      {data.prevFrom && data.prevTo ? (
        <p className="text-xs text-muted-foreground">
          {t(hasGrowth ? 'myStats.vsPrevPeriod' : 'myStats.noPrevData', {
            currentFrom: formatDate(data.from),
            currentTo: formatDate(data.to),
            from: formatDate(data.prevFrom),
            to: formatDate(data.prevTo),
          })}
        </p>
      ) : null}

      {/* 1. Ish haqi */}
      {data.payBreakdown ? (
        <WorkerPayBreakdown
          data={data.payBreakdown}
          earnedGrowth={data.earnedGrowth}
          trailing={
            isProduction ? (
              <MetricCard
                label={t('reports.workforce.activeDays')}
                value={data.activeDays}
                icon={CalendarDays}
                tone="violet"
                sub={
                  data.activeDaysGrowth != null ? (
                    <GrowthPill value={data.activeDaysGrowth} />
                  ) : undefined
                }
              />
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          <SectionHeading>{t('payBreakdown.accrualTitle')}</SectionHeading>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <MetricCard
              label={t('reports.workforce.pay')}
              value={formatMoney(data.earned)}
              icon={Wallet}
              tone="green"
              sub={
                data.earnedGrowth != null ? (
                  <GrowthPill value={data.earnedGrowth} />
                ) : undefined
              }
            />
            <MetricCard
              label={t('reports.workforce.base')}
              value={formatMoney(data.baseAmount)}
              icon={Coins}
              tone="blue"
            />
            <MetricCard
              label={t('reports.workforce.variable')}
              value={formatMoney(data.variableAmount)}
              icon={TrendingUp}
              tone="teal"
            />
            {Number(data.bonusAmount ?? 0) > 0 ? (
              <MetricCard
                label={t('payroll.summary.bonus')}
                value={formatMoney(data.bonusAmount ?? 0)}
                icon={Gift}
                tone="green"
              />
            ) : null}
            {Number(data.penaltyAmount ?? 0) > 0 ? (
              <MetricCard
                label={t('payroll.summary.penalty')}
                value={formatMoney(data.penaltyAmount ?? 0)}
                icon={TriangleAlert}
                tone="red"
              />
            ) : null}
            {isProduction ? (
              <MetricCard
                label={t('reports.workforce.activeDays')}
                value={data.activeDays}
                icon={CalendarDays}
                tone="violet"
                sub={
                  data.activeDaysGrowth != null ? (
                    <GrowthPill value={data.activeDaysGrowth} />
                  ) : undefined
                }
              />
            ) : null}
          </div>
        </div>
      )}

      {/* 2. Manba — qaysi buyurtmadan haq */}
      <WorkerSourceOrders
        totalEarned={data.sourceOrders.totalEarned}
        orders={data.sourceOrders.orders}
        workerId={workerId}
        range={range}
        linkOrders={linkOrders}
      />

      {/* 3. Ish natijasi */}
      <WorkerScorecard
        scorecard={data.scorecard}
        growth={growth}
        onRewashClick={() => setLinesFilter({ rewash: true })}
        onTopRewashClick={(serviceId) =>
          setLinesFilter({ rewash: true, serviceId })
        }
      />

      {/* 4. Xizmatlar */}
      <WorkerServiceBreakdown
        rows={data.serviceBreakdown}
        workerId={workerId}
        range={range}
        linkOrders={linkOrders}
      />

      {/* 5. Kunlik / grafik */}
      {isProduction ? (
        <WorkerProductivityCharts
          dailyTrend={data.dailyTrend}
          dailyMeasureByService={data.dailyMeasureByService}
          dailySqmByService={data.dailySqmByService}
          rewashReasons={data.rewashReasons}
          showMeasures
          workerId={workerId}
          range={range}
          linkOrders={linkOrders}
        />
      ) : null}

      {operatorScorecard ? (
        <div className="space-y-3">
          <SectionHeading>{t('myReports.sectionWork')}</SectionHeading>
          <OperatorProductivityCharts
            dailyTrend={data.dailyTrend}
            scorecard={operatorScorecard}
            workerId={workerId}
            range={range}
            linkOrders={linkOrders}
          />
        </div>
      ) : null}

      {driverScorecard ? (
        <div className="space-y-3">
          <SectionHeading>{t('myReports.sectionWork')}</SectionHeading>
          <DriverProductivityCharts
            dailyTrend={data.dailyTrend}
            scorecard={driverScorecard}
            workerId={workerId}
            range={range}
            linkOrders={linkOrders}
          />
        </div>
      ) : null}

      {/* 6. Qayta yuvish */}
      {isProduction ? (
        <WorkerRewashLines
          workerId={workerId}
          range={range}
          variant={rewashVariant}
          linkOrders={linkOrders}
        />
      ) : null}

      <WorkerWorkLinesDialog
        open={!!linesFilter}
        onOpenChange={(open) => {
          if (!open) setLinesFilter(null);
        }}
        workerId={workerId}
        range={range}
        filter={linesFilter}
        rewashVariant={rewashVariant}
        linkOrders={linkOrders}
      />
    </div>
  );
}
