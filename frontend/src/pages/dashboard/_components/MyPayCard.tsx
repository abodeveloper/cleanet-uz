import { Wallet, Coins, TrendingUp } from 'lucide-react';
import { useMyPayrollSummary } from '@/modules/payroll';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { MetricCard } from './MetricCard';

function monthStartIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01T00:00:00`;
}
function nowIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}T23:59:59`;
}

/** Operator/kassir uchun shaxsiy oylik kartasi: taxminiy haq (baza + o'zgaruvchi). */
export function MyPayCard() {
  const { t } = useTranslation();
  const { data } = useMyPayrollSummary(monthStartIso(), nowIso());

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <MetricCard
        label={t('dashboard.myStats.estEarnings')}
        value={data ? formatMoney(data.earned) : '—'}
        sub={t('dashboard.myStats.estHint')}
        icon={Wallet}
        tone="green"
      />
      <MetricCard
        label={t('reports.workforce.base')}
        value={data ? formatMoney(data.baseAmount) : '—'}
        icon={Coins}
        tone="blue"
      />
      <MetricCard
        label={t('reports.workforce.variable')}
        value={data ? formatMoney(data.variableAmount) : '—'}
        icon={TrendingUp}
        tone="teal"
      />
    </div>
  );
}
