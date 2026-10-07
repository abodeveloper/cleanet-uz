import { Wallet, Coins, TrendingUp } from 'lucide-react';
import { useMyPayPeriod, useMyPayrollSummary } from '@/modules/payroll';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { MetricCard } from './MetricCard';

/** Operator/kassir uchun shaxsiy haq kartasi: joriy to'lov davridagi taxminiy haq (baza + o'zgaruvchi). */
export function MyPayCard() {
  const { t } = useTranslation();
  // Joriy TO'LOV DAVRI (haftalik jadvalda — to'lov haftasi), kalendar oy emas.
  const { range } = useMyPayPeriod();
  const { data } = useMyPayrollSummary(range?.from ?? '', range?.to ?? '');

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
