import { Layers, Package, TrendingUp } from 'lucide-react-native';
import { View } from 'react-native';
import { useServicesReport } from '@/modules/reports';
import {
  Badge,
  Card,
  CardHeader,
  Divider,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
  StatRow,
  Text,
} from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

/** Xizmatlar tahlili — qaysi xizmat qancha pul keltirdi. */
export default function ReportsServicesScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { range, setRange, params } = useReportPeriod();
  const { data, isLoading, refetch, isRefetching } = useServicesReport(params);

  const rows = data?.rows ?? [];

  return (
    <ReportShell
      title={t('reports.services.title')}
      subtitle={t('reports.services.description')}
      range={range}
      onRangeChange={setRange}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
    >
      {isLoading ? (
        <SkeletonMetrics count={3} />
      ) : (
        <>
          <MetricGrid>
            <MetricCard
              label={t('reports.services.totalRevenue')}
              value={formatMoney(data?.totalRevenue ?? 0)}
              icon={TrendingUp}
              tone="success"
            />
            <MetricCard
              label={t('reports.services.totalOrderAmount')}
              value={formatMoney(data?.totalOrderAmount ?? 0)}
              icon={Package}
            />
            <MetricCard
              label={t('reports.services.serviceCount')}
              value={formatNumber(data?.serviceCount ?? 0)}
              icon={Layers}
            />
          </MetricGrid>

          <Card padded={false}>
            <View className="p-4 pb-2">
              <CardHeader title={t('nav.services')} icon={Layers} />
            </View>
            {rows.map((row, index) => (
              <View key={row.serviceId}>
                {index > 0 ? <Divider /> : null}
                <View className="gap-1 px-4 py-3">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text variant="bodyStrong" numberOfLines={1} className="flex-1">
                      {row.name}
                    </Text>
                    <Badge label={`${row.share}%`} tone="primary" />
                  </View>
                  <StatRow
                    label={t('reports.services.totalRevenue')}
                    value={formatMoney(row.revenue)}
                  />
                  <StatRow
                    label={t('reports.services.totalItems')}
                    value={`${formatNumber(row.itemCount)} · ${formatNumber(row.volume)} ${
                      labels.serviceUnits[row.unitType] ?? row.unitType
                    }`}
                  />
                  <StatRow
                    label={t('reports.services.avgTicket')}
                    value={formatMoney(row.avgPrice)}
                  />
                </View>
              </View>
            ))}
            {rows.length === 0 ? (
              <View className="p-4">
                <Text variant="body" tone="muted">
                  {t('reports.empty')}
                </Text>
              </View>
            ) : null}
          </Card>
        </>
      )}
    </ReportShell>
  );
}
