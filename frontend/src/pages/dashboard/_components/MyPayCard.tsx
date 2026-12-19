import { Wallet, Coins, TrendingUp } from 'lucide-react';
import { hasWorkPay, useMyPayPeriod, useMyPayrollSummary } from '@/modules/payroll';
import { useAuthStore } from '@/stores/auth-store';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { MetricCard } from './MetricCard';

/** Operator/kassir uchun shaxsiy haq kartasi: joriy to'lov davridagi taxminiy haq (baza + o'zgaruvchi). */
export function MyPayCard() {
  const { t } = useTranslation();
  // Joriy TO'LOV DAVRI (haftalik jadvalda — to'lov haftasi), kalendar oy emas.
  const { range } = useMyPayPeriod();
  const { data } = useMyPayrollSummary(range?.from ?? '', range?.to ?? '');
  // Faqat asosiy maosh oladigan lavozimda «Ish bo'yicha haq» doim 0 — chizilmaydi.
  const workPay = hasWorkPay(useAuthStore((st) => st.user?.role));

  return (
    <div className={workPay ? 'grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-3' : 'grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-2'}>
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
      {workPay ? (
        <MetricCard
          label={t('reports.workforce.variable')}
          value={data ? formatMoney(data.variableAmount) : '—'}
          hint={t('dashboard.myStatsHints.variableAmount')}
          icon={TrendingUp}
          tone="teal"
        />
      ) : null}
    </div>
  );
}
