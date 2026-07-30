import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  UserCircle,
  Wallet,
  CalendarDays,
  Coins,
  HandCoins,
  TriangleAlert,
  Gift,
  TrendingUp,
} from 'lucide-react';
import { PageHeader, LoadingState, DateRangeActiveBanner } from '@/components/common';
import { DateRangeFilter, type DateRangeValue } from '@/components/common/DateRangeFilter';
import { MetricCard, SectionHeading } from '@/pages/dashboard/_components';
import { Button } from '@/components/ui/button';
import { useWorkforceDetail } from '@/modules/reports';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { WorkerPayBreakdown } from '@/components/payroll/WorkerPayBreakdown';
import {
  WorkerScorecard,
  WorkerProductivityCharts,
  WorkerSourceOrders,
  WorkerServiceBreakdown,
  WorkerRewashLines,
  WorkerWorkLinesDialog,
  type WorkLinesFilter,
} from '@/components/reports';

export function ReportsWorkerDetailPage() {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const { workerId } = useParams<{ workerId: string }>();
  const [range, setRange] = useState<DateRangeValue>({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: '',
  });
  const [linesFilter, setLinesFilter] = useState<WorkLinesFilter>(null);
  const { data, isLoading } = useWorkforceDetail(workerId, range);
  const isProduction = data?.role === 'washer' || data?.role === 'packager';

  return (
    <div>
      <PageHeader
        title={data?.workerName ?? t('reports.workforce.worker')}
        description={
          data?.role
            ? roles[data.role]
            : t('reports.workforce.detailDescription')
        }
        icon={UserCircle}
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-stretch">
            <DateRangeFilter value={range} onChange={setRange} variant="solid" />
            {workerId ? (
              <Button variant="outline" className="w-full sm:w-auto" asChild>
                <Link to={`/payroll/accounts/${workerId}`}>
                  <HandCoins className="size-4" />
                  {t('payBreakdown.openAccount')}
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link to="/reports/workforce">
                <ArrowLeft className="size-4" />
                {t('common.actions.back')}
              </Link>
            </Button>
          </div>
        }
      />

      <DateRangeActiveBanner
        value={range}
        onClear={() => setRange({ period: '', dateFrom: '', dateTo: '' })}
        className="mb-4"
      />

      {isLoading || !data ? (
        <LoadingState />
      ) : (
        <div className="space-y-8">
          {/* 1. Ish haqi */}
          {data.payBreakdown ? (
            <WorkerPayBreakdown
              data={data.payBreakdown}
              trailing={
                isProduction ? (
                  <MetricCard
                    label={t('reports.workforce.activeDays')}
                    value={data.activeDays}
                    icon={CalendarDays}
                    tone="violet"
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
          />

          {/* 3. Ish natijasi */}
          <WorkerScorecard
            scorecard={data.scorecard}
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
            />
          ) : null}

          {/* 6. Qayta yuvish */}
          {isProduction ? (
            <WorkerRewashLines workerId={workerId} range={range} />
          ) : null}

          <WorkerWorkLinesDialog
            open={!!linesFilter}
            onOpenChange={(open) => {
              if (!open) setLinesFilter(null);
            }}
            workerId={workerId}
            range={range}
            filter={linesFilter}
          />
        </div>
      )}
    </div>
  );
}
