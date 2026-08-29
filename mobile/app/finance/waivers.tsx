import { useRouter } from 'expo-router';
import { HandCoins } from 'lucide-react-native';
import { View } from 'react-native';
import type { WaiverRecord } from '@/modules/reports';
import { useFinanceSummary, useWaiverCharts } from '@/modules/reports';
import { queryKeys } from '~/api';
import {
  Badge,
  Card,
  ChartFrame,
  DonutChart,
  FilterBar,
  InfiniteList,
  MetricCard,
  MetricGrid,
  ScreenHeader,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';
import { WAIVER_TYPE_IDS } from '~/lib/waiver-types';

interface WaiverFilters extends Record<string, string> {
  fulfillmentMode: string;
  waiveType: string;
}

const WAIVER_DEFAULTS: WaiverFilters = { fulfillmentMode: '', waiveType: '' };

/** Kechilgan summalar — kim, qancha va nima uchun kechgani. */
export default function WaiversScreen() {
  const { t } = useTranslation();
  const summary = useFinanceSummary();
  const filters = useListFilters<WaiverFilters>(WAIVER_DEFAULTS, {
    withDateRange: true,
  });
  const charts = useWaiverCharts(filters.params);

  const list = useInfiniteList<WaiverRecord>(
    queryKeys.reports.waivers,
    '/reports/finance/waivers',
    { params: filters.params },
  );

  const typeSlices = (charts.data?.byType ?? [])
    .filter((row) => Number(row.total) > 0)
    .map((row) => ({
      label:
        row.type && WAIVER_TYPE_IDS.includes(row.type as never)
          ? t(`waiver.types.${row.type}`)
          : t('finance.waivers.typeUnset'),
      value: Number(row.total),
    }));

  return (
    <>
      <ScreenHeader
        title={t('finance.waivers.title')}
        subtitle={t('finance.waivers.description')}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <MetricGrid>
          <MetricCard
            label={t('finance.summary.waived')}
            value={formatMoney(summary.data?.totalWaived ?? 0)}
            icon={HandCoins}
            tone="warning"
          />
          <MetricCard
            label={t('finance.summary.waiverCount')}
            value={String(summary.data?.waiverCount ?? 0)}
          />
        </MetricGrid>

        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          groups={[
            {
              key: 'fulfillmentMode',
              label: t('orders.filters.fulfillmentMode'),
              value: filters.filters.fulfillmentMode,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                { value: 'workshop', label: t('fulfillmentMode.workshop') },
                { value: 'on_site', label: t('fulfillmentMode.on_site') },
              ],
            },
            {
              key: 'waiveType',
              label: t('finance.waivers.type'),
              value: filters.filters.waiveType,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                ...WAIVER_TYPE_IDS.map((id) => ({
                  value: id,
                  label: t(`waiver.types.${id}`),
                })),
                { value: 'none', label: t('finance.waivers.typeUnset') },
              ],
            },
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(key as keyof WaiverFilters, value)
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />

        {typeSlices.length > 0 ? (
          <ChartFrame title={t('finance.waivers.type')}>
            <DonutChart
              data={typeSlices}
              centerValue={formatMoney(summary.data?.totalWaived ?? 0)}
              centerLabel={t('finance.summary.waived')}
              formatValue={(value) => formatMoney(value)}
            />
          </ChartFrame>
        ) : null}
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<WaiverRecord>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(record) => record.id}
          renderItem={(record) => <WaiverCard record={record} />}
          groupByDate={(record) => record.createdAt}
          emptyIcon={HandCoins}
          emptyTitle={t('finance.waivers.empty')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>
    </>
  );
}

function WaiverCard({ record }: { record: WaiverRecord }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();

  return (
    <Card onPress={() => router.push(`/orders/${record.orderId}`)}>
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text variant="subheading">#{record.orderNumber}</Text>
          <Text variant="body" numberOfLines={1}>
            {record.customerName ?? '—'}
          </Text>
          <Text variant="caption" tone="muted">
            {formatDateTime(record.createdAt)}
          </Text>
        </View>
        <Text variant="subheading" tone="warning">
          {formatMoney(record.amount)}
        </Text>
      </View>

      {/* Kechirim turi alohida qatorda: summa yonidagi tor ustunda
          «Ixtiyoriy kechish» kabi yorliq qirqilib qolardi. */}
      <View className="mt-1 flex-row">
        <Badge
          label={
            record.waiveType
              ? t(`waiver.types.${record.waiveType}`)
              : t('finance.waivers.typeUnset')
          }
        />
      </View>

      <View className="mt-2">
        {record.reason ? (
          <StatRow
            label={t('finance.waivers.reason')}
            value={record.reason}
          />
        ) : null}
        {record.performedByName ? (
          <StatRow
            label={t('finance.waivers.performedBy')}
            value={record.performedByName}
          />
        ) : null}
      </View>
    </Card>
  );
}
