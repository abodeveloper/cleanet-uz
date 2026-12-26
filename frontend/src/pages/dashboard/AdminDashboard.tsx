import { lowerFirst } from '@/modules/text/join-text';
import { Link } from 'react-router-dom';
import { IncentiveDashboardSummary } from '@/components/incentives/IncentiveDashboardSummary';
import { ReadinessCard } from '@/components/readiness/ReadinessCard';
import { InsightsSummaryCard } from '@/components/insights/InsightsSummaryCard';
import {
  Plus,
  Wallet,
  TrendingUp,
  Coins,
  ShoppingBag,
  CheckCircle2,
  Users,
  Sparkles,
  Banknote,
  ReceiptText,
  Inbox,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useDashboardStats } from '@/modules/reports';
import { useDebtorsSummary } from '@/modules/customers';
import { useInboxCounts } from '@/modules/order-requests';
import { useExpenseSummary } from '@/modules/expenses';
import { usePendingHandovers } from '@/modules/payments';
import { useIntakeCount } from '@/modules/orders';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import {
  DashboardHero,
  MetricCard,
  AttentionCard,
  LeadsAttentionCard,
  SectionHeading,
} from './_components';

export function AdminDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';

  const stats = useDashboardStats(true).data;
  const debtors = useDebtorsSummary().data;
  const expenses = useExpenseSummary().data;
  const handovers = usePendingHandovers().data ?? [];
  const leads = useInboxCounts(true).data;
  const intakeCount = useIntakeCount().data?.count ?? 0;

  const handoverCount = handovers.length;
  const handoverSum = handovers.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div className="space-y-6">
      <DashboardHero
        scene="heroOwner"
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.admin.heroSubtitle')}
        icon={Sparkles}
        cta={{ to: '/orders/new', label: t('dashboard.actions.newOrder'), icon: Plus }}
        secondaryCta={{ to: '/finance/income', label: t('nav.finance'), icon: Wallet }}
      />

      {/* Ishga tayyorlik — hammasi sozlangach o'zi yo'qoladi. */}
      <ReadinessCard />

      {/* Biznes tahlili — muammo bo'lsagina; batafsili «Tahlil» sahifasida. */}
      <InsightsSummaryCard />

      {/* Moliya */}
      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.finance')}</SectionHeading>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link to="/finance/income" className="block">
            <FinanceSummaryCard
              icon={TrendingUp}
              label={t('dashboard.metric.todayIncome')}
              value={formatMoney(stats?.todayRevenue ?? 0)}
              hint={t('dashboard.metricHints.todayIncome')}
              tone="green"
            />
          </Link>
          <Link to="/debtors" className="block">
            <FinanceSummaryCard
              icon={Coins}
              label={t('dashboard.metric.totalDebt')}
              value={formatMoney(stats?.totalDebt ?? 0)}
              hint={t('dashboard.metricHints.totalDebt')}
              tone="amber"
            />
          </Link>
        </div>
      </div>

      {/* Ishlab chiqarish / operatsiya */}
      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.operations')}</SectionHeading>
        <div className="grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label={t('dashboard.metric.ordersInProgress')}
            value={stats?.pendingOrders ?? 0}
            hint={t('dashboard.metricHints.ordersInProgress')}
            icon={ShoppingBag}
            tone="blue"
            sub={
              stats?.pendingWorkshop != null || stats?.pendingOnSite != null
                ? `${t('fulfillmentMode.workshop')}: ${stats?.pendingWorkshop ?? 0}, ${lowerFirst(t('fulfillmentMode.on_site'))}: ${stats?.pendingOnSite ?? 0}`
                : t('dashboard.metric.todaySub', { count: stats?.todayOrders ?? 0 })
            }
            to="/orders"
          />
          <MetricCard
            label={t('dashboard.metric.completedToday')}
            value={stats?.todayCompleted ?? 0}
            hint={t('dashboard.metricHints.completedToday')}
            icon={CheckCircle2}
            tone="green"
          />
          <MetricCard
            label={t('dashboard.metric.washedItems')}
            value={stats?.washerKpiItems ?? 0}
            hint={t('dashboard.metricHints.washedItems')}
            icon={Sparkles}
            tone="teal"
          />
          <MetricCard
            label={t('dashboard.stats.customers')}
            value={stats?.totalCustomers ?? 0}
            hint={t('dashboard.metricHints.customers')}
            icon={Users}
            tone="violet"
            sub={t('dashboard.metric.todaySub', { count: stats?.todayNewCustomers ?? 0 })}
            to="/customers"
          />
        </div>
      </div>

      {/* Diqqat */}
      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.attention')}</SectionHeading>
        {/* Birinchisi ikki katak: besh karta qatorda yolg'iz qolmasin, kutayotgan mijoz esa oldinda. */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <LeadsAttentionCard count={leads?.badge ?? 0} />
          </div>
          <AttentionCard
            icon={Inbox}
            label={t('dashboard.attention.pendingIntake')}
            count={intakeCount}
            hint={t('dashboard.attentionHints.pendingIntake')}
            to="/intake"
            tone="amber"
            emptyLabel={t('dashboard.attention.noIntake')}
          />
          <AttentionCard
            icon={Banknote}
            label={t('dashboard.attention.pendingHandover')}
            count={handoverCount}
            amount={formatMoney(handoverSum)}
            hint={t('dashboard.attentionHints.pendingHandover')}
            to="/cash-handover"
            tone="amber"
            emptyLabel={t('dashboard.attention.allSettled')}
          />
          <AttentionCard
            icon={ReceiptText}
            label={t('dashboard.attention.pendingExpenses')}
            count={expenses?.pendingCount ?? 0}
            amount={formatMoney(expenses?.pendingAmount ?? 0)}
            hint={t('dashboard.attentionHints.pendingExpenses')}
            to="/finance/expenses"
            tone="amber"
            emptyLabel={t('dashboard.attention.noPending')}
          />
          <AttentionCard
            icon={Coins}
            label={t('dashboard.attention.overdueDebtors')}
            count={debtors?.overdueCount ?? 0}
            amount={formatMoney(debtors?.overdueAmount ?? 0)}
            hint={t('dashboard.attentionHints.overdueDebtors')}
            to="/debtors"
            tone="red"
            emptyLabel={t('dashboard.attention.noDebtors')}
          />
        </div>
      </div>

      {/* Rag'bat — kuzatuv, ish emas: shuning uchun «Diqqat» dan keyin, ixcham. */}
      <IncentiveDashboardSummary />
    </div>
  );
}
