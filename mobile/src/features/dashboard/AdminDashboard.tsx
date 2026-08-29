import { useRouter } from 'expo-router';
import {
  Banknote,
  CheckCircle2,
  Coins,
  Inbox,
  Plus,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useDebtorsSummary } from '@/modules/customers';
import { useExpenseSummary } from '@/modules/expenses';
import { useIntakeCount } from '@/modules/orders';
import { usePendingHandovers } from '@/modules/payments';
import { useDashboardStats, useFinanceSummary } from '@/modules/reports';
import { useSubscriptionWriteBlocked } from '@/modules/subscription';
import {
  Button,
  Callout,
  Card,
  Divider,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
} from '~/components/ui';
import { AttentionRow } from '~/features/dashboard/AttentionRow';
import {
  HeroActionCard,
  SectionLabel,
} from '~/features/dashboard/HeroActionCard';
import { useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

/**
 * Korxona rahbari — mobil «buyruq markazi».
 * 1) tezkor amal  2) e'tibor  3) moliya  4) ish jarayoni.
 * Ko'rsatkichlar tarkibi web `AdminDashboard` bilan bir xil.
 */
export function AdminDashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const writeBlocked = useSubscriptionWriteBlocked();

  const stats = useDashboardStats(true);
  const finance = useFinanceSummary();
  const debtors = useDebtorsSummary();
  const expenses = useExpenseSummary();
  const handovers = usePendingHandovers();
  const intake = useIntakeCount();

  if (stats.isLoading) return <SkeletonMetrics count={4} />;

  const data = stats.data;
  const money = finance.data;
  const handoverList = handovers.data ?? [];
  const handoverCount = handoverList.length;
  const handoverSum = handoverList.reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0,
  );
  const intakeCount = intake.data?.count ?? 0;
  const pendingExpenses = expenses.data?.pendingCount ?? 0;
  const pendingExpenseAmount = expenses.data?.pendingAmount ?? 0;
  const overdueCount = debtors.data?.overdueCount ?? 0;
  const overdueAmount = debtors.data?.overdueAmount ?? 0;

  const pendingSub =
    data?.pendingWorkshop != null || data?.pendingOnSite != null
      ? `${t('fulfillmentMode.short.workshop')}: ${data?.pendingWorkshop ?? 0} · ${t('fulfillmentMode.short.on_site')}: ${data?.pendingOnSite ?? 0}`
      : t('dashboard.metric.todaySub', { count: data?.todayOrders ?? 0 });

  return (
    <View className="gap-5">
      <HeroActionCard
        title={t('dashboard.quickAction.title')}
        subtitle={t('dashboard.quickAction.description')}
        icon={Plus}
      >
        {writeBlocked ? (
          <Callout
            tone="warning"
            title={t('subscription.locked.title')}
            description={t('subscription.blocked.hint')}
          />
        ) : (
          <Button
            label={t('dashboard.quickAction.button')}
            icon={Plus}
            size="lg"
            fullWidth
            haptic="medium"
            onPress={() => router.push('/orders/new')}
          />
        )}
      </HeroActionCard>

      <View className="gap-2">
        <SectionLabel>{t('dashboard.section.attention')}</SectionLabel>
        <Card padded={false}>
          <AttentionRow
            label={t('dashboard.attention.pendingIntake')}
            count={intakeCount}
            icon={Inbox}
            tooltip={t('dashboard.attentionHints.pendingIntake')}
            emptyLabel={t('dashboard.attention.noIntake')}
            onPress={() => router.push('/intake')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.pendingHandover')}
            count={handoverCount}
            amount={formatMoney(handoverSum)}
            icon={Banknote}
            tooltip={t('dashboard.attentionHints.pendingHandover')}
            emptyLabel={t('dashboard.attention.allSettled')}
            onPress={() => router.push('/cash-handover')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.pendingExpenses')}
            count={pendingExpenses}
            amount={formatMoney(pendingExpenseAmount)}
            icon={ReceiptText}
            tooltip={t('dashboard.attentionHints.pendingExpenses')}
            emptyLabel={t('dashboard.attention.noPending')}
            onPress={() => router.push('/finance/expenses?status=pending')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.overdueDebtors')}
            count={overdueCount}
            amount={formatMoney(overdueAmount)}
            icon={Coins}
            tooltip={t('dashboard.attentionHints.overdueDebtors')}
            tone="destructive"
            emptyLabel={t('dashboard.attention.noDebtors')}
            onPress={() => router.push('/debtors?overdueOnly=true')}
          />
        </Card>
      </View>

      <View className="gap-2">
        <SectionLabel>{t('dashboard.section.finance')}</SectionLabel>
        <MetricGrid>
          <MetricCard
            label={t('dashboard.metric.todayIncome')}
            value={formatMoney(data?.todayRevenue ?? 0)}
            tooltip={t('dashboard.metricHints.todayIncome')}
            icon={TrendingUp}
            tone="success"
            onPress={() => router.push('/finance/income')}
          />
          <MetricCard
            label={t('dashboard.metric.netProfit')}
            value={formatMoney(money?.netProfit ?? 0)}
            tooltip={t('dashboard.metricHints.netProfit')}
            icon={Wallet}
            tone={Number(money?.netProfit ?? 0) >= 0 ? 'primary' : 'destructive'}
          />
          <MetricCard
            label={t('dashboard.metric.expenses')}
            value={formatMoney(money?.totalExpenses ?? 0)}
            tooltip={t('dashboard.metricHints.expenses')}
            icon={TrendingDown}
            tone="destructive"
            onPress={() => router.push('/finance/expenses')}
          />
          <MetricCard
            label={t('dashboard.metric.totalDebt')}
            value={formatMoney(money?.totalDebt ?? data?.totalDebt ?? 0)}
            tooltip={t('dashboard.metricHints.totalDebt')}
            icon={Coins}
            tone="warning"
            onPress={() => router.push('/debtors')}
          />
        </MetricGrid>
      </View>

      <View className="gap-2">
        <SectionLabel>{t('dashboard.section.operations')}</SectionLabel>
        <MetricGrid>
          <MetricCard
            label={t('dashboard.metric.ordersInProgress')}
            value={formatNumber(data?.pendingOrders ?? 0)}
            tooltip={t('dashboard.metricHints.ordersInProgress')}
            icon={ShoppingBag}
            tone="primary"
            hint={pendingSub}
            onPress={() => router.push('/orders')}
          />
          <MetricCard
            label={t('dashboard.metric.completedToday')}
            value={formatNumber(data?.todayCompleted ?? 0)}
            tooltip={t('dashboard.metricHints.completedToday')}
            icon={CheckCircle2}
            tone="success"
          />
          <MetricCard
            label={t('dashboard.metric.washedItems')}
            value={formatNumber(data?.washerKpiItems ?? 0)}
            tooltip={t('dashboard.metricHints.washedItems')}
            icon={Sparkles}
          />
          <MetricCard
            label={t('dashboard.stats.customers')}
            value={formatNumber(data?.totalCustomers ?? 0)}
            tooltip={t('dashboard.metricHints.customers')}
            icon={Users}
            hint={t('dashboard.metric.todaySub', {
              count: data?.todayNewCustomers ?? 0,
            })}
            onPress={() => router.push('/customers')}
          />
        </MetricGrid>
      </View>
    </View>
  );
}
