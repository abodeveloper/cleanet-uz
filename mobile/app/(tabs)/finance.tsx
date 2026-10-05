import { useRouter } from 'expo-router';
import { useState } from 'react';
import { MoneyGuideSheet } from '~/features/finance/MoneyGuideSheet';
import {
  ArrowLeftRight,
  BookOpenText,
  Banknote,
  CalendarCheck,
  Coins,
  HandCoins,
  TrendingDown,
  TrendingUp,
  UserRound,
  Wallet,
} from 'lucide-react-native';
import { useFinanceSummary } from '@/modules/reports';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  Divider,
  ListGroup,
  ListRow,
  MetricCard,
  MetricGrid,
  Screen,
  SkeletonMetrics,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { canManageCashHandover } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';

/**
 * Moliya markazi — kirim/chiqim jamlanmasi va bo'limlarga yo'l.
 * Web'da bu sidebardagi ochiladigan guruh; mobilda alohida ekran,
 * chunki menyu ichida menyu barmoq uchun noqulay.
 */
export default function FinanceScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const [guideOpen, setGuideOpen] = useState(false);
  const { data, isLoading, refetch, isRefetching } = useFinanceSummary();

  return (
    <>
      <AppTopBar title={t('nav.finance')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonMetrics count={4} />
        ) : (
          <MetricGrid>
            <MetricCard
              label={t('dashboard.stats.totalRevenue')}
              value={formatMoney(data?.totalRevenue ?? 0)}
              icon={TrendingUp}
              tone="success"
              onPress={() => router.push('/finance/income')}
            />
            <MetricCard
              label={t('dashboard.metric.expenses')}
              value={formatMoney(data?.totalExpenses ?? 0)}
              icon={TrendingDown}
              tone="destructive"
              onPress={() => router.push('/finance/expenses')}
            />
            <MetricCard
              label={t('dashboard.metric.netProfit')}
              value={formatMoney(data?.netProfit ?? 0)}
              icon={Wallet}
              tone={Number(data?.netProfit ?? 0) >= 0 ? 'success' : 'destructive'}
            />
            <MetricCard
              label={t('dashboard.metric.totalDebt')}
              value={formatMoney(data?.totalDebt ?? 0)}
              icon={Coins}
              tone="warning"
              onPress={() => router.push('/debtors')}
            />
          </MetricGrid>
        )}

        <ListGroup>
          <ListRow
            icon={BookOpenText}
            iconTone="primary"
            title={t('moneyGuide.title')}
            onPress={() => setGuideOpen(true)}
          />
        </ListGroup>

        <ListGroup title={t('nav.finance')}>
          {canManageCashHandover(role) ? (
            <>
              <ListRow
                icon={Banknote}
                iconTone="primary"
                title={t('nav.cashHandover')}
                onPress={() => router.push('/cash-handover')}
              />
              <Divider inset />
            </>
          ) : null}
          {/* Tartib web menyusi bilan bir xil (`financeNavGroup`). */}
          <ListRow
            icon={CalendarCheck}
            title={t('nav.cashClose')}
            onPress={() => router.push('/finance/cash-close')}
          />
          <Divider inset />
          <ListRow
            icon={ArrowLeftRight}
            title={t('nav.cashboxes')}
            onPress={() => router.push('/finance/cashboxes')}
          />
          <Divider inset />
          <ListRow
            icon={TrendingDown}
            iconTone="destructive"
            title={t('nav.expenses')}
            onPress={() => router.push('/finance/expenses')}
          />
          <Divider inset />
          <ListRow
            icon={HandCoins}
            title={t('nav.waivers')}
            onPress={() => router.push('/finance/waivers')}
          />
          <Divider inset />
          <ListRow
            icon={TrendingUp}
            iconTone="success"
            title={t('nav.income')}
            onPress={() => router.push('/finance/income')}
          />
          <Divider inset />
          <ListRow
            icon={Coins}
            iconTone="warning"
            title={t('nav.debtors')}
            onPress={() => router.push('/debtors')}
          />
          {role === 'company_admin' ? (
            <>
              <Divider inset />
              <ListRow
                icon={UserRound}
                title={t('nav.ownerAccount')}
                onPress={() => router.push('/finance/owner')}
              />
            </>
          ) : null}
        </ListGroup>

        <ListGroup title={t('nav.payrollGroup')}>
          <ListRow
            icon={Wallet}
            title={t('nav.payroll')}
            onPress={() => router.push('/payroll')}
          />
          <Divider inset />
          <ListRow
            icon={HandCoins}
            title={t('nav.employeeAccounts')}
            onPress={() => router.push('/payroll/accounts')}
          />
        </ListGroup>
      </Screen>
      <MoneyGuideSheet visible={guideOpen} onClose={() => setGuideOpen(false)} pathname="/finance" />
    </>
  );
}
