import {
  CheckCircle2,
  Package,
  Ruler,
  ShieldCheck,
  Truck,
  Wallet,
} from 'lucide-react';
import { useMyPayPeriod, useMyPayrollSummary, formatWorkerMeasureBreakdown, formatWorkShareCount, formatQualityScore, formatRewashRateOneDecimal } from '@/modules/payroll';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { MetricCard } from './MetricCard';

/** Xodimning JORIY TO'LOV DAVRIDAGI ko'rsatkichlari: bajarilgan ish, hajm, sifat, taxminiy haq. */
export function MyEarningsCards() {
  const { t } = useTranslation();
  // Joriy TO'LOV DAVRI (haftalik jadvalda — to'lov haftasi), kalendar oy emas.
  const { range } = useMyPayPeriod();
  const { data } = useMyPayrollSummary(range?.from ?? '', range?.to ?? '');

  const earned = data ? formatMoney(data.earned) : '—';

  // Haydovchi: safar bo'yicha (olib kelish / yetkazish), buyurtma foizidan haq.
  if (data?.role === 'driver') {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          label={t('dashboard.myStats.pickups')}
          value={data.pickupCount}
          hint={t('dashboard.myStatsHints.pickups')}
          icon={Package}
          tone="blue"
        />
        <MetricCard
          label={t('dashboard.myStats.deliveries')}
          value={data.deliveryCount}
          hint={t('dashboard.myStatsHints.deliveries')}
          icon={Truck}
          tone="teal"
        />
        <MetricCard
          label={t('dashboard.myStats.estEarnings')}
          value={earned}
          sub={t('dashboard.myStats.estHint')}
          hint={t('dashboard.myStatsHints.estEarnings')}
          icon={Wallet}
          tone="violet"
        />
      </div>
    );
  }

  const workCount = formatWorkShareCount(data?.workCount);
  const measure = formatWorkerMeasureBreakdown(data, {
    sqMeter: t('services.units.sqMeter'),
    piece: t('services.units.piece'),
    kg: t('services.units.kg'),
  });
  const rewashRate = data ? Number(data.rewashRate) : null;
  const qualityScore = formatQualityScore(rewashRate);
  const qualityTone =
    rewashRate == null
      ? 'teal'
      : rewashRate <= 5
        ? 'green'
        : rewashRate <= 15
          ? 'amber'
          : 'red';

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        label={t('dashboard.myStats.doneThisMonth')}
        value={workCount}
        hint={t('dashboard.myStatsHints.doneThisMonth')}
        icon={CheckCircle2}
        tone="green"
      />
      <MetricCard
        label={t('dashboard.myStats.volume')}
        value={measure}
        hint={t('dashboard.myStatsHints.volume')}
        icon={Ruler}
        tone="blue"
      />
      <MetricCard
        label={t('dashboard.myStats.quality')}
        value={qualityScore}
        sub={
          rewashRate != null
            ? t('dashboard.myStats.rewashRateSub', {
                rate: formatRewashRateOneDecimal(rewashRate),
              })
            : undefined
        }
        hint={t('dashboard.myStatsHints.quality')}
        icon={ShieldCheck}
        tone={qualityTone}
      />
      <MetricCard
        label={t('dashboard.myStats.estEarnings')}
        value={earned}
        sub={t('dashboard.myStats.estHint')}
        hint={t('dashboard.myStatsHints.estEarnings')}
        icon={Wallet}
        tone="violet"
      />
    </div>
  );
}
