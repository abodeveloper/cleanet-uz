import { CheckCircle2, RefreshCw, ShoppingBag, XCircle } from 'lucide-react-native';
import { useOrdersReport } from '@/modules/reports';
import {
  Card,
  CardHeader,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
  StatRow,
} from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useLabels, useOrderStatusLabel, useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

/** Buyurtmalar tahlili — holat taqsimoti, bekorlar va qayta yuvish. */
export default function ReportsOrdersScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const statusLabel = useOrderStatusLabel();
  const { range, setRange, params } = useReportPeriod();
  const { data, isLoading, refetch, isRefetching } = useOrdersReport(params);

  return (
    <ReportShell
      title={t('reports.orders.title')}
      subtitle={t('reports.orders.description')}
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
              label={t('reports.orders.created')}
              value={formatNumber(data?.created ?? 0)}
              icon={ShoppingBag}
              tone="primary"
            />
            <MetricCard
              label={t('reports.orders.completed')}
              value={formatNumber(data?.completed ?? 0)}
              icon={CheckCircle2}
              tone="success"
            />
            <MetricCard
              label={t('reports.orders.cancelled')}
              value={formatNumber(data?.cancelled.count ?? 0)}
              icon={XCircle}
              tone="destructive"
              hint={formatMoney(data?.cancelled.value ?? 0)}
            />
            <MetricCard
              label={t('reports.orders.rewashRate')}
              value={`${data?.rewash.rate ?? 0}%`}
              icon={RefreshCw}
              tone={Number(data?.rewash.rate ?? 0) > 5 ? 'destructive' : 'default'}
              hint={t('reports.orders.rewashSub', {
                returned: data?.rewash.returned ?? 0,
                counted: data?.rewash.counted ?? 0,
              })}
            />
          </MetricGrid>

          {(data?.statusCounts ?? []).length > 0 ? (
            <Card>
              <CardHeader title={t('reports.orders.statusDistribution')} />
              {(data?.statusCounts ?? []).map((row) => (
                <StatRow
                  key={row.status}
                  label={statusLabel(row.status)}
                  value={formatNumber(row.count)}
                />
              ))}
            </Card>
          ) : null}

          {(data?.cancelled.reasons ?? []).length > 0 ? (
            <Card>
              <CardHeader title={t('reports.orders.cancelReasons')} />
              {(data?.cancelled.reasons ?? []).map((row) => (
                <StatRow
                  key={row.reason}
                  label={
                    labels.cancelReasonCategories[row.reason] ??
                    t('reports.orders.legacyCancelReason')
                  }
                  value={formatNumber(row.count)}
                />
              ))}
            </Card>
          ) : null}

          {(data?.rewash.reasons ?? []).length > 0 ? (
            <Card>
              <CardHeader title={t('reports.orders.rewashBreakdown')} />
              {(data?.rewash.reasons ?? []).map((row) => (
                <StatRow
                  key={row.reason}
                  label={labels.rewashCategories[row.reason] ?? row.reason}
                  value={formatNumber(row.count)}
                />
              ))}
            </Card>
          ) : null}

          <Card>
            <CardHeader title={t('reports.orders.stagesTitle')} />
            <StatRow
              label={t('reports.orders.stagePickup')}
              value={t('reports.orders.hours', {
                hours: data?.stages.pickupLag ?? '0',
              })}
            />
            <StatRow
              label={t('reports.orders.stageWash')}
              value={t('reports.orders.hours', {
                hours: data?.stages.wash ?? '0',
              })}
            />
            <StatRow
              label={t('reports.orders.stagePackage')}
              value={t('reports.orders.hours', {
                hours: data?.stages.package ?? '0',
              })}
            />
          </Card>
        </>
      )}
    </ReportShell>
  );
}
