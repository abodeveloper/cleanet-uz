import { useState } from 'react';
import { View } from 'react-native';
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

type Period = 'thisMonth' | 'lastMonth';

/**
 * «Natijalarim → Statistika» (mobil): hajm, unumdorlik va sifat. Pul bu yerda
 * yo'q — u «Hisobim» da.
 */
export function MyStatsView() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<Period>('thisMonth');
  const { data, isLoading } = useMyWorkforceDetail({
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

      <View className="gap-4">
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
