import { useRouter } from 'expo-router';
import { Coins, Smile, UserPlus, Users } from 'lucide-react-native';
import { View } from 'react-native';
import { useCustomersReport } from '@/modules/reports';
import {
  Card,
  CardHeader,
  Divider,
  ListRow,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
  StatRow,
  Text,
} from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

/** Mijozlar va sifat — yangi mijozlar, qaytish darajasi, qarz yoshi. */
export default function ReportsCustomersScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { range, setRange, params } = useReportPeriod();
  const { data, isLoading, refetch, isRefetching } = useCustomersReport(params);

  return (
    <ReportShell
      title={t('nav.reportsCustomers')}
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
              label={t('reports.kpi.newCustomers')}
              value={formatNumber(data?.newCustomers ?? 0)}
              icon={UserPlus}
              tone="primary"
            />
            <MetricCard
              label={t('dashboard.stats.customers')}
              value={formatNumber(data?.totalCustomers ?? 0)}
              icon={Users}
            />
            <MetricCard
              label={t('followUps.quality.stats.satisfaction')}
              value={`${data?.quality.satisfactionRate ?? 0}%`}
              icon={Smile}
              tone="success"
            />
            <MetricCard
              label={t('followUps.quality.stats.complaints')}
              value={formatNumber(data?.quality.complaints ?? 0)}
              icon={Coins}
              tone={data?.quality.complaints ? 'destructive' : 'default'}
            />
          </MetricGrid>

          <Card>
            <CardHeader title={t('reports.customers.debtAging')} icon={Coins} />
            <StatRow
              label={t('reports.customers.agingCurrent')}
              value={formatMoney(data?.debtAging.current ?? 0)}
            />
            <StatRow
              label={t('reports.customers.aging7')}
              value={formatMoney(data?.debtAging.d7 ?? 0)}
            />
            <StatRow
              label={t('reports.customers.aging30')}
              value={formatMoney(data?.debtAging.d30 ?? 0)}
              tone="warning"
            />
            <StatRow
              label={t('reports.customers.aging30plus')}
              value={formatMoney(data?.debtAging.d30plus ?? 0)}
              tone="destructive"
            />
          </Card>

          {(data?.topCustomers ?? []).length > 0 ? (
            <Card padded={false}>
              <View className="p-4 pb-2">
                <CardHeader title={t('reports.customers.topCustomers')} />
              </View>
              {(data?.topCustomers ?? []).map((row, index) => (
                <View key={row.customerId}>
                  {index > 0 ? <Divider /> : null}
                  <ListRow
                    title={row.name}
                    subtitle={`${formatNumber(row.orders)}`}
                    onPress={() => router.push(`/customers/${row.customerId}`)}
                    right={
                      <Text variant="bodyStrong">
                        {formatMoney(row.revenue)}
                      </Text>
                    }
                  />
                </View>
              ))}
            </Card>
          ) : null}

          {(data?.topDebtors ?? []).length > 0 ? (
            <Card padded={false}>
              <View className="p-4 pb-2">
                <CardHeader title={t('reports.customers.topDebtors')} />
              </View>
              {(data?.topDebtors ?? []).map((row, index) => (
                <View key={row.customerId}>
                  {index > 0 ? <Divider /> : null}
                  <ListRow
                    title={row.name}
                    subtitle={row.phone ?? undefined}
                    onPress={() => router.push(`/customers/${row.customerId}`)}
                    right={
                      <Text variant="bodyStrong" tone="destructive">
                        {formatMoney(row.balance)}
                      </Text>
                    }
                  />
                </View>
              ))}
            </Card>
          ) : null}
        </>
      )}
    </ReportShell>
  );
}
