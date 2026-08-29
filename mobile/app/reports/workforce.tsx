import { useRouter } from 'expo-router';
import { RefreshCw, Users, Wallet } from 'lucide-react-native';
import { View } from 'react-native';
import { useWorkforceReport } from '@/modules/reports';
import {
  Badge,
  Card,
  CardHeader,
  Divider,
  ListRow,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
  Text,
} from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

/** Xodimlar tahlili — kim qancha ishlagan va qancha haq. */
export default function ReportsWorkforceScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const { range, setRange, params } = useReportPeriod();
  const { data, isLoading, refetch, isRefetching } = useWorkforceReport(params);

  const rows = data?.rows ?? [];

  return (
    <ReportShell
      title={t('nav.reportsWorkforce')}
      range={range}
      onRangeChange={setRange}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
    >
      {isLoading ? (
        <SkeletonMetrics count={2} />
      ) : (
        <>
          <MetricGrid>
            <MetricCard
              label={t('payroll.summary.total')}
              value={formatMoney(data?.totalPay ?? 0)}
              icon={Wallet}
              tone="primary"
            />
            <MetricCard
              label={t('payroll.summary.workers')}
              value={formatNumber(data?.workerCount ?? 0)}
              icon={Users}
            />
          </MetricGrid>

          <Card padded={false}>
            <View className="p-4 pb-2">
              <CardHeader title={t('nav.users')} icon={Users} />
            </View>
            {rows.map((row, index) => (
              <View key={row.workerId}>
                {index > 0 ? <Divider /> : null}
                <ListRow
                  title={row.workerName}
                  subtitle={`${labels.roles[row.role] ?? row.role} · ${formatNumber(
                    row.workCount,
                  )}`}
                  onPress={() =>
                    router.push(`/reports/workforce/${row.workerId}`)
                  }
                  right={
                    <View className="items-end gap-1">
                      <Text variant="bodyStrong">
                        {formatMoney(row.earned)}
                      </Text>
                      {Number(row.rewashRate) > 0 ? (
                        <Badge
                          label={`${row.rewashRate}%`}
                          tone="warning"
                          icon={RefreshCw}
                        />
                      ) : null}
                    </View>
                  }
                />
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
