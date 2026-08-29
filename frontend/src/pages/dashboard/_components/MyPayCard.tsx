import { Wallet, Coins, TrendingUp } from 'lucide-react';
import { monthToDateRange, useMyPayrollSummary } from '@/modules/payroll';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { MetricCard } from './MetricCard';

/** Operator/kassir uchun shaxsiy oylik kartasi: taxminiy haq (baza + o'zgaruvchi). */
export function MyPayCard() {
  const { t } = useTranslation();
  const period = monthToDateRange();
  const { data } = useMyPayrollSummary(period.from, period.to);

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <MetricCard
        label={t('dashboard.myStats.estEarnings')}
        value={data ? formatMoney(data.earned) : '—'}
        sub={t('dashboard.myStats.estHint')}
        hint={t('dashboard.myStatsHints.estEarnings')}
        icon={Wallet}
        tone="green"
      />
      <MetricCard
        label={t('reports.workforce.base')}
        value={data ? formatMoney(data.baseAmount) : '—'}
        hint={t('dashboard.myStatsHints.baseAmount')}
        icon={Coins}
        tone="blue"
      />
      <MetricCard
        label={t('reports.workforce.variable')}
        value={data ? formatMoney(data.variableAmount) : '—'}
        hint={t('dashboard.myStatsHints.variableAmount')}
        icon={TrendingUp}
        tone="teal"
      />
    </div>
  );
}
