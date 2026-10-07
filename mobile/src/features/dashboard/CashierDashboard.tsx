import { useRouter } from 'expo-router';
import {
  Banknote,
  Coins,
  HandCoins,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useDebtorsSummary } from '@/modules/customers';
import { useExpenseSummary } from '@/modules/expenses';
import { usePendingHandovers } from '@/modules/payments';
import { useCashClose, useDashboardStats, useFinanceSummary } from '@/modules/reports';
import {
  Button,
  Card,
  CardHeader,
  Divider,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
  StatRow,
} from '~/components/ui';
import { AttentionRow } from '~/features/dashboard/AttentionRow';
import {
  HeroActionCard,
  SectionLabel,
} from '~/features/dashboard/HeroActionCard';
import { MyStatsSection } from '~/features/dashboard/MyStatsSection';
import { useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { toBusinessDateKey } from '~/lib/format-date';

/** Hisobchi — kassa topshirig'i birinchi, keyin e'tibor va kun raqamlari. */
export function CashierDashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const stats = useDashboardStats(true);
  const finance = useFinanceSummary();
  const today = useCashClose(toBusinessDateKey(new Date()));
  const debtors = useDebtorsSummary();
  const expenses = useExpenseSummary();
  const pending = usePendingHandovers();

  if (stats.isLoading) return <SkeletonMetrics count={4} />;

  const data = stats.data;
  const money = finance.data;
  const pendingList = pending.data ?? [];
  const pendingCount = pendingList.length;
  const pendingTotal = pendingList.reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0,
  );

  return (
    <View className="gap-5">
      <HeroActionCard
        title={t('nav.cashHandover')}
        subtitle={
          pendingCount > 0
            ? t('dashboard.cashier.heroPending', {
                count: pendingCount,
                amount: formatMoney(pendingTotal),
              })
            : t('dashboard.cashier.heroSettled')
        }
        icon={Banknote}
        iconTone={pendingCount > 0 ? 'warning' : 'success'}
      >
        <Button
          label={t('nav.cashHandover')}
          icon={Banknote}
          size="lg"
          fullWidth
          haptic="medium"
          onPress={() => router.push('/cash-handover')}
        />
      </HeroActionCard>

      <View className="gap-2">
        <SectionLabel>{t('dashboard.section.attention')}</SectionLabel>
        <Card padded={false}>
          <AttentionRow
            label={t('dashboard.attention.pendingHandover')}
            count={pendingCount}
            amount={formatMoney(pendingTotal)}
            icon={Banknote}
            tooltip={t('dashboard.attentionHints.pendingHandover')}
            emptyLabel={t('dashboard.attention.allSettled')}
            onPress={() => router.push('/cash-handover')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.pendingExpenses')}
            count={expenses.data?.pendingCount ?? 0}
            amount={formatMoney(expenses.data?.pendingAmount ?? 0)}
            icon={ReceiptText}
            tooltip={t('dashboard.attentionHints.pendingExpenses')}
            emptyLabel={t('dashboard.attention.noPending')}
            onPress={() => router.push('/finance/expenses?status=pending')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.overdueDebtors')}
            count={debtors.data?.overdueCount ?? 0}
            amount={formatMoney(debtors.data?.overdueAmount ?? 0)}
            icon={Coins}
            tooltip={t('dashboard.attentionHints.overdueDebtors')}
            tone="destructive"
            emptyLabel={t('dashboard.attention.noDebtors')}
            onPress={() => router.push('/debtors?overdueOnly=true')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.debtors')}
            count={debtors.data?.debtorCount ?? 0}
            amount={formatMoney(debtors.data?.totalDebt ?? 0)}
            icon={Coins}
            tooltip={t('dashboard.attentionHints.debtors')}
            emptyLabel={t('dashboard.attention.noDebtors')}
            onPress={() => router.push('/debtors')}
          />
        </Card>
      </View>

      <View className="gap-2">
        <SectionLabel>{t('mobile.home.overview')}</SectionLabel>
        <MetricGrid>
          <MetricCard
            label={t('dashboard.metric.todayIncome')}
            value={formatMoney(data?.todayRevenue ?? 0)}
            tooltip={t('dashboard.metricHints.todayIncome')}
            icon={TrendingUp}
            tone="success"
            onPress={() => router.push('/finance/income')}
          />
          {/* Kassirning raqami — bugungi KASSA. Ilgari bu yerda korxonaning
              «Sof foyda»si turardi: kassirning ishi emas, tushunchaning o'zi
              esa rahbar sahifasidan ham olib tashlangan. */}
          <MetricCard
            label={t('cashboxes.today.title')}
            value={formatMoney(
              today.data?.record?.isClosed
                ? (today.data.record.countedCash ?? 0)
                : (today.data?.netCashExpected ?? 0),
            )}
            icon={Wallet}
            tone="primary"
            onPress={() => router.push('/finance/cash-close')}
          />
          <MetricCard
            label={t('dashboard.metric.totalDebt')}
            value={formatMoney(money?.totalDebt ?? data?.totalDebt ?? 0)}
            tooltip={t('dashboard.metricHints.totalDebt')}
            icon={Coins}
            tone="warning"
            onPress={() => router.push('/debtors')}
          />
          <MetricCard
            label={t('nav.waivers')}
            value={formatMoney(data?.totalWaived ?? 0)}
            tooltip={t('dashboard.metricHints.waivers')}
            icon={HandCoins}
            onPress={() => router.push('/finance/waivers')}
          />
        </MetricGrid>
      </View>

      {money ? (
        <Card>
          <CardHeader
            title={t('dashboard.section.revenueByMethod')}
            icon={TrendingDown}
          />
          <StatRow
            label={t('payment.cash')}
            value={formatMoney(money.revenueByMethod.cash)}
          />
          <StatRow
            label={t('payment.click')}
            value={formatMoney(money.revenueByMethod.click)}
          />
        </Card>
      ) : null}

      <MyStatsSection variant="pay" />
    </View>
  );
}
