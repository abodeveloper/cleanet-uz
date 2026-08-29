import {
  Activity,
  CheckCircle2,
  Package,
  RefreshCw,
  Truck,
} from 'lucide-react-native';
import { useState } from 'react';
import { useMyWorkforceDetail } from '@/modules/reports';
import { formatWorkShareCount, formatQualityScore, formatRewashRateOneDecimal } from '@/modules/payroll';
import {
  ChartFrame,
  MetricCard,
  MetricGrid,
  MiniBarChart,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonMetrics,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';

type Period = 'thisMonth' | 'lastMonth';

/** «Ish statistikasi» — hajm, unumdorlik va sifat (qayta yuvish ulushi). */
export default function MyStatsScreen() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<Period>('thisMonth');
  const { data, isLoading, refetch, isRefetching } = useMyWorkforceDetail({
    period,
  });

  const trend = (data?.dailyTrend ?? []).map((point) => ({
    label: point.day,
    value: point.count,
  }));
  const measureTrend = (data?.dailyTrend ?? []).map((point) => ({
    label: point.day,
    value:
      point.measureSqm ?? point.measureKg ?? point.measurePiece ?? 0,
  }));

  return (
    <>
      <ScreenHeader title={t('nav.myStats')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <SegmentedControl<Period>
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'thisMonth', label: t('common.dateFilter.thisMonth') },
            { value: 'lastMonth', label: t('common.dateFilter.lastMonth') },
          ]}
        />

        {isLoading ? (
          <SkeletonMetrics count={4} />
        ) : (
          <>
            <MetricGrid>
              <MetricCard
                label={t('dashboard.myStats.doneThisMonth')}
                value={formatWorkShareCount(data?.workCount)}
                tooltip={t('dashboard.myStatsHints.doneThisMonth')}
                icon={CheckCircle2}
                tone="primary"
              />
              <MetricCard
                label={t('dashboard.myStats.volume')}
                value={formatNumber(data?.totalMeasure ?? 0)}
                icon={Package}
              />
              <MetricCard
                label={t('dashboard.myStats.quality')}
                value={formatQualityScore(data?.rewashRate)}
                hint={t('dashboard.myStats.rewashRateSub', {
                  rate: formatRewashRateOneDecimal(data?.rewashRate ?? 0),
                })}
                tooltip={t('dashboard.myStatsHints.quality')}
                icon={RefreshCw}
                tone={
                  Number(data?.rewashRate ?? 0) > 5
                    ? Number(data?.rewashRate ?? 0) > 15
                      ? 'destructive'
                      : 'warning'
                    : 'success'
                }
              />
              <MetricCard
                label={t('reports.workforce.activeDays')}
                value={formatNumber(data?.activeDays ?? 0)}
                icon={Activity}
                hint={t('reports.workforce.avgPerDay', {
                  count: formatNumber(data?.avgPerDay ?? 0),
                })}
              />
              {(data?.pickupCount ?? 0) > 0 || (data?.deliveryCount ?? 0) > 0 ? (
                <>
                  <MetricCard
                    label={t('dashboard.myStats.pickups')}
                    value={formatNumber(data?.pickupCount ?? 0)}
                    icon={Truck}
                  />
                  <MetricCard
                    label={t('dashboard.myStats.deliveries')}
                    value={formatNumber(data?.deliveryCount ?? 0)}
                    icon={Truck}
                  />
                </>
              ) : null}
            </MetricGrid>

            {trend.length > 0 ? (
              <ChartFrame
                title={t('myReports.sectionStats')}
                subtitle={t('myReports.dailySqmSub', {
                  avg: formatNumber(data?.avgPerDay ?? 0),
                })}
                value={formatWorkShareCount(data?.workCount ?? 0)}
              >
                <MiniBarChart data={trend} />
              </ChartFrame>
            ) : null}

            {measureTrend.some((point) => point.value > 0) ? (
              <ChartFrame
                title={t('dashboard.myStats.volume')}
                value={formatNumber(data?.totalMeasure ?? 0)}
              >
                <MiniBarChart data={measureTrend} tone="info" />
              </ChartFrame>
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}
