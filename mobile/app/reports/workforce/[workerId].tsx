import { useLocalSearchParams } from 'expo-router';
import { CheckCircle2, Package, RefreshCw, Wallet } from 'lucide-react-native';
import { useWorkforceDetail } from '@/modules/reports';
import {
  Card,
  CardHeader,
  ChartFrame,
  MetricCard,
  MetricGrid,
  MiniBarChart,
  SkeletonMetrics,
  StatRow,
} from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

/** Bitta xodimning davr bo'yicha ko'rsatkichlari. */
export default function WorkerDetailScreen() {
  const { workerId } = useLocalSearchParams<{ workerId: string }>();
  const { t } = useTranslation();
  const { range, setRange, params } = useReportPeriod();
  const { data, isLoading, refetch, isRefetching } = useWorkforceDetail(
    workerId,
    range,
  );

  const trend = (data?.dailyTrend ?? []).map((point) => ({
    label: point.day,
    value: point.count,
  }));

  return (
    <ReportShell
      title={data?.workerName ?? t('nav.reportsWorkforce')}
      subtitle={data?.role ? t(`roles.${data.role}`) : undefined}
      range={range}
      onRangeChange={setRange}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
    >
      {isLoading ? (
        <SkeletonMetrics count={4} />
      ) : (
        <>
          <MetricGrid>
            <MetricCard
              label={t('dashboard.myStats.doneThisMonth')}
              value={formatNumber(data?.workCount ?? 0)}
              icon={CheckCircle2}
              tone="primary"
            />
            <MetricCard
              label={t('dashboard.myStats.volume')}
              value={formatNumber(data?.totalMeasure ?? 0)}
              icon={Package}
            />
            <MetricCard
              label={t('reports.kpi.revenue')}
              value={formatMoney(data?.earned ?? 0)}
              icon={Wallet}
              tone="success"
            />
            <MetricCard
              label={t('dashboard.myStats.quality')}
              value={`${formatNumber(data?.rewashRate ?? 0)}%`}
              icon={RefreshCw}
              tone={
                Number(data?.rewashRate ?? 0) > 5 ? 'destructive' : 'success'
              }
            />
          </MetricGrid>

          {trend.length > 0 ? (
            <ChartFrame
              title={t('myReports.sectionStats')}
              value={formatNumber(data?.workCount ?? 0)}
            >
              <MiniBarChart data={trend} />
            </ChartFrame>
          ) : null}

          {(data?.serviceBreakdown ?? []).length > 0 ? (
            <Card>
              <CardHeader title={t('nav.services')} />
              {(data?.serviceBreakdown ?? []).map((row) => (
                <StatRow
                  key={row.serviceId}
                  label={`${row.serviceName} · ${formatNumber(row.itemCount)}`}
                  value={formatMoney(row.earned)}
                />
              ))}
            </Card>
          ) : null}
        </>
      )}
    </ReportShell>
  );
}
