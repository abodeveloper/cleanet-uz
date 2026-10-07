import { useState } from 'react';
import { View } from 'react-native';
import { useMyPayPeriod } from '@/modules/payroll';
import { useMyWorkforceDetail } from '@/modules/reports';
import {
  ChartFrame,
  MiniBarChart,
  SegmentedControl,
  SkeletonMetrics,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';
import { RoleStatMetrics } from '~/features/reports/RoleStatMetrics';

type Period = 'current' | 'lastMonth';

/**
 * «Natijalarim → Statistika» (mobil): hajm, unumdorlik va sifat. Pul bu yerda
 * yo'q — u «Hisobim» da.
 */
export function MyStatsView() {
  const { t } = useTranslation();
  // Odatiy davr — korxonaning JORIY TO'LOV DAVRI: haftada to'lansa to'lov
  // haftasi, aks holda shu oy (web `MyWorkStatsPanel` bilan bir xil qoida).
  const [period, setPeriod] = useState<Period>('current');
  const { period: payPeriod } = useMyPayPeriod();
  const weekly = payPeriod?.kind === 'week';
  const { data, isLoading } = useMyWorkforceDetail(
    period === 'lastMonth'
      ? { period: 'lastMonth' }
      : weekly
        ? { period: 'custom', dateFrom: payPeriod.from, dateTo: payPeriod.to }
        : { period: 'thisMonth' },
  );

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

      <View className="gap-4">
        <SegmentedControl<Period>
          value={period}
          onChange={setPeriod}
          options={[
            {
              value: 'current',
              label: weekly
                ? t('dashboard.myStats.currentWeek')
                : t('common.dateFilter.thisMonth'),
            },
            { value: 'lastMonth', label: t('common.dateFilter.lastMonth') },
          ]}
        />

        {isLoading ? (
          <SkeletonMetrics count={4} />
        ) : (
          <>
            {data ? <RoleStatMetrics data={data} /> : null}

            {trend.length > 0 ? (
              <ChartFrame
                title={t('myReports.sectionStats')}
                subtitle={t('myReports.dailySqmSub', {
                  avg: formatNumber(data?.avgPerDay ?? 0),
                })}
                value={formatNumber(trend.reduce((sum, p) => sum + p.value, 0))}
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
      </View>
    </>
  );
}
