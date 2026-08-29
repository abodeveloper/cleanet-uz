import {
  Coins,
  Package,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useOverviewReport } from '@/modules/reports';
import {
  ChartFrame,
  DonutChart,
  MetricCard,
  MetricGrid,
  MiniBarChart,
  RankBars,
  SkeletonMetrics,
  Text,
} from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useOrderStatusLabel, useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

/** Asosiy ko'rsatkichlar — biznesning umumiy holati. */
export default function ReportsOverviewScreen() {
  const { t } = useTranslation();
  const statusLabel = useOrderStatusLabel();
  const { range, setRange, params } = useReportPeriod();
  const { data, isLoading, refetch, isRefetching } = useOverviewReport(params);

  const kpi = data?.kpi;
  const trend = (data?.trend ?? []).map((point) => ({
    label: point.day,
    value: Number(point.revenue || 0),
  }));
  const ordersTrend = (data?.trend ?? []).map((point) => ({
    label: point.day,
    value: point.orders,
  }));

  return (
    <ReportShell
      title={t('reports.overview.title')}
      subtitle={t('reports.overview.description')}
      range={range}
      onRangeChange={setRange}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
    >
      {isLoading ? (
        <SkeletonMetrics count={6} />
      ) : (
        <>
          <MetricGrid>
            <MetricCard
              label={t('reports.kpi.revenue')}
              value={formatMoney(kpi?.revenue ?? 0)}
              icon={TrendingUp}
              tone="success"
              trend={
                kpi?.revenueGrowth != null
                  ? {
                      value: `${kpi.revenueGrowth}%`,
                      direction: kpi.revenueGrowth >= 0 ? 'up' : 'down',
                    }
                  : undefined
              }
            />
            <MetricCard
              label={t('reports.kpi.profit')}
              value={formatMoney(kpi?.profit ?? 0)}
              icon={Wallet}
              tone={Number(kpi?.profit ?? 0) >= 0 ? 'success' : 'destructive'}
              hint={t('reports.kpi.margin', { margin: kpi?.margin ?? '0' })}
            />
            <MetricCard
              label={t('reports.kpi.expenses')}
              value={formatMoney(kpi?.expenses ?? 0)}
              icon={Coins}
              tone="destructive"
            />
            <MetricCard
              label={t('reports.kpi.orders')}
              value={formatNumber(kpi?.orders ?? 0)}
              icon={ShoppingBag}
              tone="primary"
            />
            <MetricCard
              label={t('reports.kpi.avgCheck')}
              value={formatMoney(kpi?.avgCheck ?? 0)}
              icon={Package}
            />
            <MetricCard
              label={t('reports.kpi.newCustomers')}
              value={formatNumber(kpi?.newCustomers ?? 0)}
              icon={Users}
            />
            <MetricCard
              label={t('reports.kpi.debt')}
              value={formatMoney(kpi?.debt ?? 0)}
              icon={Coins}
              tone="warning"
              hint={t('reports.kpi.debtHint')}
            />
            <MetricCard
              label={t('reports.overview.wipOpen')}
              value={formatNumber(kpi?.wipOpen ?? 0)}
              icon={Package}
            />
          </MetricGrid>

          {trend.length > 0 ? (
            <ChartFrame
              title={t('reports.overview.revenueTrend')}
              value={formatMoney(kpi?.revenue ?? 0)}
            >
              <MiniBarChart data={trend} />
            </ChartFrame>
          ) : null}

          {ordersTrend.length > 0 ? (
            <ChartFrame
              title={t('reports.overview.ordersTrend')}
              value={formatNumber(kpi?.orders ?? 0)}
            >
              <MiniBarChart data={ordersTrend} tone="info" />
            </ChartFrame>
          ) : null}

          {/* Reyting — raqamlar qatori emas, ulush chizig'i bilan:
              telefonda «kim/nima oldinda» bir qarashda ko'rinsin. */}
          {(data?.topServices ?? []).length > 0 ? (
            <ChartFrame title={t('reports.overview.topServices')}>
              <RankBars
                data={(data?.topServices ?? []).map((row) => ({
                  label: row.name,
                  value: Number(row.revenue || 0),
                }))}
                formatValue={(value) => formatMoney(value)}
              />
            </ChartFrame>
          ) : null}

          {(data?.topWorkers ?? []).length > 0 ? (
            <ChartFrame title={t('reports.overview.topWorkers')}>
              <RankBars
                tone="info"
                data={(data?.topWorkers ?? []).map((row) => ({
                  label: row.name,
                  value: Number(row.earned || 0),
                }))}
                formatValue={(value) => formatMoney(value)}
              />
            </ChartFrame>
          ) : null}

          {(data?.wipByStatus ?? []).length > 0 ? (
            <ChartFrame title={t('reports.overview.wipByStatus')}>
              <DonutChart
                data={(data?.wipByStatus ?? []).map((row) => ({
                  label: statusLabel(row.status),
                  value: row.count,
                }))}
                centerValue={formatNumber(kpi?.wipOpen ?? 0)}
                centerLabel={t('reports.overview.wipOpen')}
                formatValue={(value) => formatNumber(value)}
              />
            </ChartFrame>
          ) : null}

          <View className="h-2" />
          <Text variant="caption" tone="muted">
            {t('reports.hints.revenue')}
          </Text>
        </>
      )}
    </ReportShell>
  );
}
