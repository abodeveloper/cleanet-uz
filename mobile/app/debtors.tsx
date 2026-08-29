import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertTriangle, Coins, Phone } from 'lucide-react-native';
import { useCallback } from 'react';
import { Linking, View } from 'react-native';
import type { Debtor } from '@/modules/customers';
import { useDebtorsSummary } from '@/modules/customers';
import { queryKeys } from '~/api';
import {
  Badge,
  Button,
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
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';
import { useRouteFilterSeed } from '~/lib/use-route-filter-seed';

/** Qarzdorlar — muddati o'tganlar tepada, bir teginishda qo'ng'iroq. */
export default function DebtorsScreen() {
  const { t } = useTranslation();
  const filters = useListFilters(
    { overdueOnly: '' },
    {
      sort: { defaultSortBy: 'debtBalance', defaultSortOrder: 'desc' },
    },
  );

  const routeParams = useLocalSearchParams<{ overdueOnly?: string }>();
  const setFilters = filters.setFilters;
  useRouteFilterSeed(
    routeParams.overdueOnly === 'true' ? 'overdueOnly=true' : '',
    useCallback(() => {
      setFilters({ overdueOnly: 'true' });
    }, [setFilters]),
  );

  const summary = useDebtorsSummary();
  const list = useInfiniteList<Debtor>(
    queryKeys.customers.all,
    '/customers/debtors',
    { params: filters.params },
  );

  return (
    <>
      <ScreenHeader
        title={t('debtors.title')}
        subtitle={t('debtors.description')}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <MetricGrid>
          <MetricCard
            label={t('debtors.summary.totalDebt')}
            value={formatMoney(summary.data?.totalDebt ?? 0)}
            icon={Coins}
            tone="destructive"
            hint={`${summary.data?.debtorCount ?? 0}`}
          />
          <MetricCard
            label={t('debtors.summary.overdue')}
            value={formatMoney(summary.data?.overdueAmount ?? 0)}
            icon={AlertTriangle}
            tone="warning"
            hint={`${summary.data?.overdueCount ?? 0}`}
          />
        </MetricGrid>
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t('debtors.searchPlaceholder')}
        />
        <FilterBar
          sort={
            filters.sort
              ? {
                  sortBy: filters.sort.sortBy,
                  sortOrder: filters.sort.sortOrder,
                  onChange: filters.sort.setSort,
                  options: [
                    {
                      value: 'debtBalance',
                      label: t('common.fields.debt'),
                    },
                    {
                      value: 'debtDueAt',
                      label: t('debtors.fields.dueDate'),
                    },
                    {
                      value: 'fullName',
                      label: t('common.fields.fullName'),
                    },
                  ],
                }
              : undefined
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
        <FilterChips
          value={filters.filters.overdueOnly}
          onChange={(value) => filters.setFilter('overdueOnly', value)}
          options={[
            { value: '', label: t('common.dateFilter.all') },
            {
              value: 'true',
              label: t('debtors.summary.overdue'),
            },
          ]}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<Debtor>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(debtor) => debtor.id}
          renderItem={(debtor) => <DebtorCard debtor={debtor} />}
          emptyIcon={Coins}
          emptyTitle={t('debtors.empty')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>
    </>
  );
}

function DebtorCard({ debtor }: { debtor: Debtor }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDate } = useFormatDate();

  return (
    <Card onPress={() => router.push(`/customers/${debtor.id}`)}>
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text variant="subheading" numberOfLines={1}>
            {debtor.fullName}
          </Text>
          <Text variant="caption" tone="muted">
            {debtor.phoneNumber}
          </Text>
        </View>
        {debtor.overdue ? (
          <Badge label={t('debtors.overdue')} tone="destructive" />
        ) : null}
      </View>
      <View className="mt-2 gap-1">
        <StatRow
          label={t('common.fields.debt')}
          value={formatMoney(debtor.debtBalance)}
        />
        {debtor.debtDueAt ? (
          <StatRow
            label={t('debtors.fields.dueDate')}
            value={formatDate(debtor.debtDueAt)}
          />
        ) : null}
        <StatRow
          label={t('debtors.fields.unpaidOrders')}
          value={String(debtor.unpaidOrders)}
        />
      </View>
      {debtor.phoneNumber ? (
        <View className="mt-3">
          <Button
            label={t('common.actions.call')}
            icon={Phone}
            variant="outline"
            size="sm"
            fullWidth
            onPress={() => void Linking.openURL(`tel:${debtor.phoneNumber}`)}
          />
        </View>
      ) : null}
    </Card>
  );
}
