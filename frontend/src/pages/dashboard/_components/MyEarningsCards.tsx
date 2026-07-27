import {
  CheckCircle2,
  Package,
  Ruler,
  ShieldCheck,
  Truck,
  Wallet,
} from 'lucide-react';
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

/** Xodimning shu oylik shaxsiy ko'rsatkichlari: bajarilgan ish, hajm, sifat, taxminiy haq. */
export function MyEarningsCards() {
  const { t } = useTranslation();
  const { data } = useMyPayrollSummary(monthStartIso(), nowIso());

  const earned = data ? formatMoney(data.earned) : '—';

  // Haydovchi: safar bo'yicha (olib kelish / yetkazish), buyurtma foizidan haq.
  if (data?.role === 'driver') {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          label={t('dashboard.myStats.pickups')}
          value={data.pickupCount}
          icon={Package}
          tone="blue"
        />
        <MetricCard
          label={t('dashboard.myStats.deliveries')}
          value={data.deliveryCount}
          icon={Truck}
          tone="teal"
        />
        <MetricCard
          label={t('dashboard.myStats.estEarnings')}
          value={earned}
          sub={t('dashboard.myStats.estHint')}
          icon={Wallet}
          tone="violet"
        />
      </div>
    );
  }

  const workCount = data?.workCount ?? '0';
  const measure = data ? Number(data.totalMeasure).toLocaleString() : '0';
  const rewash = data ? `${Number(data.rewashRate).toFixed(1)}%` : '—';

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        label={t('dashboard.myStats.doneThisMonth')}
        value={workCount}
        icon={CheckCircle2}
        tone="green"
      />
      <MetricCard
        label={t('dashboard.myStats.volume')}
        value={measure}
        icon={Ruler}
        tone="blue"
      />
      <MetricCard
        label={t('dashboard.myStats.quality')}
        value={rewash}
        sub={t('dashboard.myStats.rewashHint')}
        icon={ShieldCheck}
        tone="teal"
      />
      <MetricCard
        label={t('dashboard.myStats.estEarnings')}
        value={earned}
        sub={t('dashboard.myStats.estHint')}
        icon={Wallet}
        tone="violet"
      />
    </div>
  );
}
