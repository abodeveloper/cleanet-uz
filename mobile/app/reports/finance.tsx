import {
  Coins,
  PieChart,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useCashFlowReport, usePnlReport } from '@/modules/reports';
import {
  Card,
  CardHeader,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
  StatRow,
  Text,
} from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/** Foyda va zarar — daromad, xarajat va ularning tarkibi. */
export default function ReportsFinanceScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { range, setRange, params } = useReportPeriod();
  const cashFlow = useCashFlowReport(params);
  const { data, isLoading, refetch, isRefetching } = usePnlReport(params);

  return (
    <ReportShell
      title={t('nav.reportsFinance')}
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
              label={t('reports.kpi.revenue')}
              value={formatMoney(data?.revenue ?? 0)}
              icon={TrendingUp}
              tone="success"
            />
            <MetricCard
              label={t('reports.kpi.expenses')}
              value={formatMoney(data?.totalExpenses ?? 0)}
              icon={TrendingDown}
              tone="destructive"
            />
            <MetricCard
              label={t('reports.kpi.profit')}
              value={formatMoney(data?.profit ?? 0)}
              icon={PieChart}
              tone={Number(data?.profit ?? 0) >= 0 ? 'success' : 'destructive'}
              hint={t('reports.kpi.margin', { margin: data?.margin ?? '0' })}
            />
            <MetricCard
              label={t('reports.kpi.debt')}
              value={formatMoney(data?.debt ?? 0)}
              icon={Coins}
              tone="warning"
            />
          </MetricGrid>

          <Card>
            <CardHeader title={t('dashboard.section.revenueByMethod')} />
            <StatRow
              label={t('payment.cash')}
              value={formatMoney(data?.incomeByMethod.cash ?? 0)}
            />
            <StatRow
              label={t('payment.click')}
              value={formatMoney(data?.incomeByMethod.click ?? 0)}
            />
            <StatRow
              label={t('payment.terminal')}
              value={formatMoney(data?.incomeByMethod.terminal ?? 0)}
            />
          </Card>

          {(data?.expensesByCategory ?? []).length > 0 ? (
            <Card>
              <CardHeader title={t('nav.expenses')} icon={TrendingDown} />
              {(data?.expensesByCategory ?? []).map((row) => (
                <StatRow
                  key={row.category}
                  label={
                    labels.expenseCategories.find(
                      (item) => item.value === row.category,
                    )?.label ?? row.category
                  }
                  value={formatMoney(row.total)}
                />
              ))}
            </Card>
          ) : null}

          {(data?.revenueByService ?? []).length > 0 ? (
            <Card>
              <CardHeader title={t('nav.services')} />
              {(data?.revenueByService ?? []).map((row) => (
                <StatRow
                  key={row.name}
                  label={row.name}
                  value={formatMoney(row.revenue)}
                />
              ))}
            </Card>
          ) : null}

          {/* Pul harakati — «kassada qancha qoldi» degan savolga javob.
              Mobilda umuman yo'q edi, holbuki kun oxirida aynan shu
              raqam so'raladi. */}
          {cashFlow.data ? (
            <Card>
              <CardHeader
                title={t('reports.finance.cashFlowTitle')}
                subtitle={t('reports.finance.cashFlowNote')}
                icon={Wallet}
              />
              {cashFlow.data.accounts.map((account) => (
                <View key={account.account} className="gap-1 py-2">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text variant="bodyStrong">
                      {labels.payment[account.account] ?? account.account}
                    </Text>
                    <Text variant="bodyStrong">
                      {formatMoney(account.closing)}
                    </Text>
                  </View>
                  <View className="flex-row flex-wrap gap-x-3">
                    <Text variant="caption" tone="muted">
                      {t('reports.finance.cashFlowOpening')}:{' '}
                      {formatMoney(account.opening)}
                    </Text>
                    <Text variant="caption" tone="success">
                      {t('reports.finance.cashFlowInflow')}: +
                      {formatMoney(account.inflow)}
                    </Text>
                    <Text variant="caption" tone="destructive">
                      {t('reports.finance.cashFlowOutflow')}: −
                      {formatMoney(account.outflow)}
                    </Text>
                  </View>
                </View>
              ))}
              <View className="mt-1 border-t border-divider pt-2">
                <StatRow
                  label={t('common.fields.total')}
                  value={formatMoney(cashFlow.data.totals.closing)}
                  tone="primary"
                />
              </View>
            </Card>
          ) : null}

          <Card>
            <CardHeader title={t('nav.waivers')} />
            <StatRow
              label={t('finance.summary.waived')}
              value={formatMoney(data?.totalWaived ?? 0)}
              tone="warning"
            />
            <StatRow
              label={t('orderDetail.fields.discount')}
              value={formatMoney(data?.discounts ?? 0)}
            />
            <StatRow
              label={t('reports.orders.cancelLoss')}
              value={formatMoney(data?.cancelLoss ?? 0)}
              tone="destructive"
            />
          </Card>
        </>
      )}
    </ReportShell>
  );
}
