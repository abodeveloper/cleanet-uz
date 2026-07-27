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
import { MetricCard } from '@/pages/dashboard/_components';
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
          data?.role ? roles[data.role] : t('reports.workforce.detailDescription')
        }
        icon={UserCircle}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeFilter value={range} onChange={setRange} variant="solid" />
            {workerId ? (
              <Button variant="outline" asChild>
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
        <div className="space-y-6">
          {data.payBreakdown ? (
            <>
              <WorkerPayBreakdown data={data.payBreakdown} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {isProduction ? (
                  <MetricCard
                    label={t('reports.workforce.activeDays')}
                    value={data.activeDays}
                    icon={CalendarDays}
                    tone="violet"
                  />
                ) : (
                  <MetricCard
                    label={t('reports.workforce.salary')}
                    value={formatMoney(data.monthlySalary)}
                    icon={Wallet}
                    tone="violet"
                  />
                )}
              </div>
            </>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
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
              <MetricCard
                label={t('payroll.summary.bonus')}
                value={formatMoney(data.bonusAmount ?? 0)}
                icon={Gift}
                tone="green"
              />
              <MetricCard
                label={t('payroll.summary.penalty')}
                value={formatMoney(data.penaltyAmount ?? 0)}
                icon={TriangleAlert}
                tone="red"
              />
              {isProduction ? (
                <MetricCard
                  label={t('reports.workforce.activeDays')}
                  value={data.activeDays}
                  icon={CalendarDays}
                  tone="violet"
                />
              ) : (
                <MetricCard
                  label={t('reports.workforce.salary')}
                  value={formatMoney(data.monthlySalary)}
                  icon={Wallet}
                  tone="violet"
                />
              )}
            </div>
          )}

          <WorkerScorecard
            scorecard={data.scorecard}
            onRewashClick={() => setLinesFilter({ rewash: true })}
            onTopRewashClick={(serviceId) =>
              setLinesFilter({ rewash: true, serviceId })
            }
          />

          <WorkerSourceOrders
            totalEarned={data.sourceOrders.totalEarned}
            orders={data.sourceOrders.orders}
            workerId={workerId}
            range={range}
          />

          <WorkerServiceBreakdown
            rows={data.serviceBreakdown}
            workerId={workerId}
            range={range}
          />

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
