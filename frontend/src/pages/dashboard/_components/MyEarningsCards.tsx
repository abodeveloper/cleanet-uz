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
import { useAuthStore } from '@/stores/auth-store';
import { MetricCard } from './MetricCard';

/** Xodimning JORIY TO'LOV DAVRIDAGI ko'rsatkichlari: bajarilgan ish, hajm, sifat, taxminiy haq. */
export function MyEarningsCards() {
  const { t } = useTranslation();
  // Joriy TO'LOV DAVRI (haftalik jadvalda — to'lov haftasi), kalendar oy emas.
  const { range } = useMyPayPeriod();
  const { data } = useMyPayrollSummary(range?.from ?? '', range?.to ?? '');

  // Ko'rinish ROLDAN, javobdan emas: javob kelguncha (yoki xato bo'lsa)
  // `data?.role` bo'sh va haydovchiga yuvuvchining «0 · 100%» kartalari
  // chiqib qolardi.
  const isDriver = useAuthStore((s) => s.user?.role) === 'driver';
  const empty = '—';
  const earned = data ? formatMoney(data.earned) : empty;

  // Haydovchi: safar bo'yicha (olib kelish / yetkazish), buyurtma foizidan haq.
  if (isDriver) {
    return (
      <div className="grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          label={t('dashboard.myStats.pickups')}
          value={data?.pickupCount ?? empty}
          hint={t('dashboard.myStatsHints.pickups')}
          icon={Package}
          tone="blue"
        />
        <MetricCard
          label={t('dashboard.myStats.deliveries')}
          value={data?.deliveryCount ?? empty}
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

  const workCount = data ? formatWorkShareCount(data.workCount) : empty;
  const measure = data
    ? formatWorkerMeasureBreakdown(data, {
        sqMeter: t('services.units.sqMeter'),
        piece: t('services.units.piece'),
        kg: t('services.units.kg'),
      })
    : empty;
  const rewashRate = data ? Number(data.rewashRate) : null;
  const qualityScore = data ? formatQualityScore(rewashRate) : empty;
  const qualityTone =
    rewashRate == null
      ? 'teal'
      : rewashRate <= 5
        ? 'green'
        : rewashRate <= 15
          ? 'amber'
          : 'red';

  return (
    <div className="grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
