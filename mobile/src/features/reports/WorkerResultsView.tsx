import { useState } from 'react';
import { View } from 'react-native';
import { useWorkforceDetail } from '@/modules/reports';
import {
  Card,
  CardHeader,
  ChartFrame,
  MiniBarChart,
  SegmentedControl,
  SkeletonMetrics,
  StatRow,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';
import { RoleStatMetrics } from './RoleStatMetrics';

type Period = 'thisMonth' | 'lastMonth';

/**
 * Xodim kartasining «Natijalar» tabi (mobil, `/users/:id?tab=results`):
 * hajm, sifat, kunlik ish va xizmatlar. PUL bu yerda YO'Q — u «Hisob»
 * tabida (web bilan bir xil qoida). Ilgari alohida ekran edi
 * (`/reports/workforce/:id`) va daromadni ham ko'rsatardi.
 */
export function WorkerResultsView({ workerId }: { workerId: string }) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<Period>('thisMonth');
  const { data, isLoading } = useWorkforceDetail(workerId, { period });

  const trend = (data?.dailyTrend ?? []).map((point) => ({
    label: point.day,
    value: point.count,
  }));

  return (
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
        <SkeletonMetrics count={3} />
      ) : (
        <>
          {data ? <RoleStatMetrics data={data} /> : null}

          {trend.length > 0 ? (
            <ChartFrame
              title={t('myReports.sectionStats')}
              value={formatNumber(trend.reduce((sum, p) => sum + p.value, 0))}
            >
              <MiniBarChart data={trend} />
            </ChartFrame>
          ) : null}

          {(data?.serviceBreakdown ?? []).length > 0 ? (
            <Card>
              <CardHeader title={t('nav.services')} />
              {(data?.serviceBreakdown ?? []).map((row) => (
                <StatRow
                  key={row.serviceId}
                  label={row.serviceName}
                  value={formatNumber(row.itemCount)}
                />
              ))}
            </Card>
          ) : null}
        </>
      )}
    </View>
  );
}
