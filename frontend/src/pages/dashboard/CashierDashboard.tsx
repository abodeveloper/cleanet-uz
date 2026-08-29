import {
  Banknote,
  TrendingUp,
  Wallet,
  Coins,
  CreditCard,
  Smartphone,
  ReceiptText,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useDashboardStats, useFinanceSummary } from '@/modules/reports';
import { useDebtorsSummary } from '@/modules/customers';
import { useExpenseSummary } from '@/modules/expenses';
import { usePendingHandovers } from '@/modules/payments';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  DashboardHero,
  MetricCard,
  AttentionCard,
  SectionHeading,
  MyPayCard,
} from './_components';

export function CashierDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';

  const stats = useDashboardStats(true).data;
  const finance = useFinanceSummary().data;
  const debtors = useDebtorsSummary().data;
  const expenses = useExpenseSummary().data;
  const handovers = usePendingHandovers().data ?? [];

  const handoverCount = handovers.length;
  const handoverSum = handovers.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div className="space-y-6">
      <DashboardHero
        title={t('dashboard.welcome.title', { name })}
        subtitle={
          handoverCount > 0
            ? t('dashboard.cashier.heroPending', {
                count: handoverCount,
                amount: formatMoney(handoverSum),
              })
            : t('dashboard.cashier.heroSettled')
        }
        icon={Wallet}
        cta={{ to: '/cash-handover', label: t('nav.cashHandover'), icon: Banknote }}
        secondaryCta={{ to: '/finance/income', label: t('nav.income'), icon: TrendingUp }}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t('dashboard.metric.todayIncome')}
          value={formatMoney(stats?.todayRevenue ?? 0)}
          hint={t('dashboard.metricHints.todayIncome')}
          icon={TrendingUp}
          tone="green"
          to="/finance/income"
        />
        <MetricCard
          label={t('dashboard.metric.netProfit')}
          value={formatMoney(finance?.netProfit ?? 0)}
          hint={t('dashboard.metricHints.netProfit')}
          icon={Wallet}
          tone="teal"
        />
        <MetricCard
          label={t('dashboard.metric.totalDebt')}
          value={formatMoney(finance?.totalDebt ?? 0)}
          hint={t('dashboard.metricHints.totalDebt')}
          icon={Coins}
          tone="amber"
          to="/debtors"
        />
        <MetricCard
          label={t('dashboard.metric.overdueDebtors')}
          value={debtors?.overdueCount ?? 0}
          hint={t('dashboard.metricHints.overdueDebtors')}
          icon={Coins}
          tone="red"
          sub={formatMoney(debtors?.overdueAmount ?? 0)}
          to="/debtors"
        />
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.revenueByMethod')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard
            label={t('payment.cash')}
            value={formatMoney(finance?.revenueByMethod.cash ?? 0)}
            hint={t('dashboard.metricHints.revenueCash')}
            icon={Banknote}
            tone="green"
          />
          <MetricCard
            label={t('payment.click')}
            value={formatMoney(finance?.revenueByMethod.click ?? 0)}
            hint={t('dashboard.metricHints.revenueClick')}
            icon={Smartphone}
            tone="blue"
          />
          <MetricCard
            label={t('payment.terminal')}
            value={formatMoney(finance?.revenueByMethod.terminal ?? 0)}
            hint={t('dashboard.metricHints.revenueTerminal')}
            icon={CreditCard}
            tone="violet"
          />
        </div>
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.myStats.title')}</SectionHeading>
        <MyPayCard />
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.attention')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
            label={t('dashboard.attention.debtors')}
            count={debtors?.debtorCount ?? 0}
            amount={formatMoney(debtors?.totalDebt ?? 0)}
            hint={t('dashboard.attentionHints.debtors')}
            to="/debtors"
            tone="red"
            emptyLabel={t('dashboard.attention.noDebtors')}
          />
        </div>
      </div>
    </div>
  );
}
