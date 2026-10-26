import { useRouter } from 'expo-router';
import {
  CheckCircle2,
  Coins,
  Package,
  Ruler,
  ShieldCheck,
  TrendingUp,
  Truck,
  Wallet,
} from 'lucide-react-native';
import { View } from 'react-native';
import { payPeriodLabel, useMyPayPeriod, useMyPayrollSummary, formatWorkerMeasureBreakdown, formatWorkShareCount, formatQualityScore, formatRewashRateOneDecimal } from '@/modules/payroll';
import { Badge, MetricCard, MetricGrid } from '~/components/ui';
import { SectionLabel } from '~/features/dashboard/HeroActionCard';
import { resources, useTranslation } from '~/i18n';
import { useLocaleStore } from '~/i18n/locale-store';
import { formatMoney, formatNumber } from '~/lib/format';
import { useAuthStore } from '~/stores/auth-store';

/**
 * Xodimning shu oylik shaxsiy ko'rsatkichlari — web'dagi
 * `MyPayCard` / `MyEarningsCards` bilan bir xil ma'lumot.
 *
 * `variant`:
 *  - `pay`  — operator/kassir: taxminiy haq = baza + o'zgaruvchi
 *  - `work` — maydon xodimi: bajarilgan ish, hajm, sifat, taxminiy haq
 *    (haydovchida hajm/sifat o'rniga safar soni — haqi safardan hisoblanadi)
 */
export function MyStatsSection({
  variant = 'work',
}: {
  variant?: 'pay' | 'work';
}) {
  const { t } = useTranslation();
  const router = useRouter();
  // Joriy TO'LOV DAVRI (haftalik jadvalda — to'lov haftasi), kalendar oy emas.
  const { period, range } = useMyPayPeriod();
  const { data } = useMyPayrollSummary(range?.from ?? '', range?.to ?? '');
  const locale = useLocaleStore((st) => st.locale);
  // Davr — sarlavha yonidagi ixcham belgi («5–11 oktabr» / «Oktabr»).
  const periodLabel = period
    ? payPeriodLabel(period, resources[locale].date.months, locale === 'en')
    : '';

  // Ko'rinish ROLDAN, javobdan emas: javob kelguncha `data?.role` bo'sh va
  // haydovchiga yuvuvchining kartalari chiqib qolardi (web bilan bir xil).
  const isDriver = useAuthStore((st) => st.user?.role) === 'driver';
  const openMyPay = () => router.push('/my-account');
  const earned = data ? formatMoney(data.earned) : '—';
  const measureBreakdown = data
    ? formatWorkerMeasureBreakdown(data, {
        sqMeter: t('services.units.sqMeter'),
        piece: t('services.units.piece'),
        kg: t('services.units.kg'),
      })
    : '—';

  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-2">
        <SectionLabel>{t('dashboard.myStats.title')}</SectionLabel>
        {periodLabel ? <Badge label={periodLabel} tone="neutral" /> : null}
      </View>
      <MetricGrid>
        {variant === 'pay' ? (
          <>
            <MetricCard
              label={t('dashboard.myStats.estEarnings')}
              value={earned}
              hint={t('dashboard.myStats.estHint')}
              tooltip={t('dashboard.myStatsHints.estEarnings')}
              icon={Wallet}
              tone="success"
              onPress={openMyPay}
            />
            <MetricCard
              label={t('reports.workforce.base')}
              value={data ? formatMoney(data.baseAmount) : '—'}
              tooltip={t('dashboard.myStatsHints.baseAmount')}
              icon={Coins}
              tone="primary"
              onPress={openMyPay}
            />
            <MetricCard
              label={t('reports.workforce.variable')}
              value={data ? formatMoney(data.variableAmount) : '—'}
              tooltip={t('dashboard.myStatsHints.variableAmount')}
              icon={TrendingUp}
              onPress={openMyPay}
            />
          </>
        ) : isDriver ? (
          <>
            <MetricCard
              label={t('dashboard.myStats.pickups')}
              value={data ? formatNumber(data.pickupCount) : '—'}
              tooltip={t('dashboard.myStatsHints.pickups')}
              icon={Package}
              tone="primary"
            />
            <MetricCard
              label={t('dashboard.myStats.deliveries')}
              value={data ? formatNumber(data.deliveryCount) : '—'}
              tooltip={t('dashboard.myStatsHints.deliveries')}
              icon={Truck}
            />
            <MetricCard
              label={t('dashboard.myStats.estEarnings')}
              value={earned}
              hint={t('dashboard.myStats.estHint')}
              tooltip={t('dashboard.myStatsHints.estEarnings')}
              icon={Wallet}
              tone="success"
              onPress={openMyPay}
            />
          </>
        ) : (
          <>
            <MetricCard
              label={t('dashboard.myStats.doneThisMonth')}
              value={data ? formatWorkShareCount(data.workCount) : '—'}
              tooltip={t('dashboard.myStatsHints.doneThisMonth')}
              icon={CheckCircle2}
              tone="success"
              onPress={() => router.push('/my-work?view=stats')}
            />
            <MetricCard
              label={t('dashboard.myStats.volume')}
              value={measureBreakdown}
              tooltip={t('dashboard.myStatsHints.volume')}
              icon={Ruler}
              tone="primary"
              onPress={() => router.push('/my-work?view=stats')}
            />
            <MetricCard
              label={t('dashboard.myStats.quality')}
              value={data ? formatQualityScore(data.rewashRate) : '—'}
              hint={
                data
                  ? t('dashboard.myStats.rewashRateSub', {
                      rate: formatRewashRateOneDecimal(data.rewashRate),
                    })
                  : undefined
              }
              tooltip={t('dashboard.myStatsHints.quality')}
              icon={ShieldCheck}
              tone={
                data && Number(data.rewashRate) > 5
                  ? Number(data.rewashRate) > 15
                    ? 'destructive'
                    : 'warning'
                  : 'success'
              }
              onPress={() => router.push('/my-work?view=stats')}
            />
            <MetricCard
              label={t('dashboard.myStats.estEarnings')}
              value={earned}
              hint={t('dashboard.myStats.estHint')}
              tooltip={t('dashboard.myStatsHints.estEarnings')}
              icon={Wallet}
              tone="success"
              onPress={openMyPay}
            />
          </>
        )}
      </MetricGrid>
    </View>
  );
}
