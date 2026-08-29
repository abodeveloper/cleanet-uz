import { useRouter } from 'expo-router';
import { TrendingUp } from 'lucide-react-native';
import { View } from 'react-native';
import type { IncomeRecord } from '@/modules/reports';
import { useFinanceSummary, useIncomeRecorders } from '@/modules/reports';
import { queryKeys } from '~/api';
import {
  Badge,
  Card,
  FilterBar,
  FilterChips,
  InfiniteList,
  MetricCard,
  MetricGrid,
  ScreenHeader,
  SearchField,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';

interface IncomeFilters extends Record<string, string> {
  paymentMethod: string;
  recordedById: string;
  fulfillmentMode: string;
}

const INCOME_DEFAULTS: IncomeFilters = {
  paymentMethod: '',
  recordedById: '',
  fulfillmentMode: '',
};

/** Kirim — mijozlardan qabul qilingan to'lovlar. */
export default function IncomeScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const filters = useListFilters<IncomeFilters>(INCOME_DEFAULTS, {
    withDateRange: true,
  });
  const recorders = useIncomeRecorders();

  const summary = useFinanceSummary();
  const list = useInfiniteList<IncomeRecord>(
    queryKeys.reports.financeSummary,
    '/reports/finance/income',
    { params: filters.params },
  );

  return (
    <>
      <ScreenHeader
        title={t('finance.income.title')}
        subtitle={t('finance.income.description')}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <MetricGrid>
          <MetricCard
            label={t('finance.income.totalIncome')}
            value={formatMoney(summary.data?.totalRevenue ?? 0)}
            icon={TrendingUp}
            tone="success"
          />
          <MetricCard
            label={t('payment.cash')}
            value={formatMoney(summary.data?.revenueByMethod.cash ?? 0)}
          />
        </MetricGrid>
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t('orders.searchPlaceholder')}
        />
        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          dateLabel={t('common.dateFilter.byPayment')}
          groups={[
            {
              key: 'recordedById',
              label: t('finance.income.recordedBy'),
              value: filters.filters.recordedById,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                ...(recorders.data ?? []).map((person) => ({
                  value: person.id,
                  label: person.fullName,
                })),
              ],
            },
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
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(key as keyof IncomeFilters, value)
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
        <FilterChips
          value={filters.filters.paymentMethod}
          onChange={(value) => filters.setFilter('paymentMethod', value)}
          options={[
            { value: '', label: t('common.dateFilter.all') },
            ...labels.paymentMethods.map((option) => ({
              value: option.value,
              label: option.label,
            })),
          ]}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<IncomeRecord>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(record) => record.id}
          renderItem={(record) => <IncomeCard record={record} />}
          groupByDate={(record) => record.createdAt}
          emptyIcon={TrendingUp}
          emptyTitle={t('finance.income.empty')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>
    </>
  );
}

function IncomeCard({ record }: { record: IncomeRecord }) {
  const { t } = useTranslation();
  const labels = useLabels();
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
        <View className="items-end gap-1">
          <Text variant="subheading" tone="success">
            {formatMoney(record.amount)}
          </Text>
          <Badge
            label={labels.payment[record.paymentMethod] ?? record.paymentMethod}
            tone={record.paymentMethod === 'cash' ? 'warning' : 'info'}
          />
        </View>
      </View>

      <View className="mt-2">
        <StatRow
          label={t('finance.income.status.label')}
          value={t(`finance.income.status.${record.status}`)}
          tone={record.status === 'completed' ? 'success' : 'warning'}
        />
        {record.collectedByName ? (
          <StatRow
            label={t('finance.income.collectedBy')}
            value={record.collectedByName}
          />
        ) : null}
        {record.confirmedByName ? (
          <StatRow
            label={t('finance.income.confirmedBy')}
            value={record.confirmedByName}
          />
        ) : null}
      </View>
    </Card>
  );
}
