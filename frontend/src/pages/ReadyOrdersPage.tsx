import { PackageCheck } from 'lucide-react';
import { Navigate, useSearchParams } from 'react-router-dom';
import type { OperatorReadyOrder, WarehouseCounts } from '@/modules/orders';
import { useOperatorReadyCounts } from '@/modules/orders';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  DateRangeFilter,
  FilterCountChips,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  segmentTabsCountBadge,
} from '@/components/common';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useListFilters } from '@/hooks/useListFilters';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { OperatorReadyCard } from './tasks/TaskCards';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';

const READY_TABS = ['unscheduled', 'scheduled'] as const;
const URGENCY_FILTERS = ['all', 'overdue', 'today', 'upcoming'] as const;

function UnscheduledList() {
  const { t } = useTranslation();
  const { orderTypeOptions } = useLabels();
  const filters = useListFilters(
    { orderType: '', urgent: '', period: '', dateFrom: '', dateTo: '' },
    300,
    undefined,
    { persistSearchInUrl: true, keyPrefix: 'ro-unsch-' },
  );
  const dateRangeValue = {
    period: filters.filters.period,
    dateFrom: filters.filters.dateFrom,
    dateTo: filters.filters.dateTo,
  };
  const params = { ...filters.params, scheduled: 'unscheduled' };

  return (
    <div className="space-y-4">
      <PaginatedListView<OperatorReadyOrder>
        above={
          <ListToolbar
            search={filters.search}
            onSearchChange={filters.setSearch}
            searchPlaceholder={t('tasks.operator.searchPlaceholder')}
            dateFilter={
              <DateRangeFilter
                value={dateRangeValue}
                onChange={filters.setFilters}
                label={t('common.dateFilter.byCreated')}
              />
            }
            filters={[
              {
                key: 'orderType',
                label: t('orders.filters.orderType'),
                value: filters.filters.orderType,
                options: orderTypeOptions,
                onChange: (value) => filters.setFilter('orderType', value),
              },
              {
                key: 'urgent',
                label: t('orders.filters.urgent'),
                value: filters.filters.urgent,
                options: [{ value: 'true', label: t('orderUrgent.badge') }],
                onChange: (value) => filters.setFilter('urgent', value),
              },
            ]}
            onClear={filters.clearAll}
            showClear={filters.hasActiveFilters}
          />
        }
        bare
        queryKey={['orders', 'operator-ready', params]}
        url="/orders/operator-ready"
        params={params}
        emptyTitle={t('tasks.operator.emptyUnscheduled')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(orders) => (
          <div className="space-y-4">
            {orders.map((order) => (
              <OperatorReadyCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}

function ScheduledList({ counts }: { counts?: WarehouseCounts }) {
  const { t } = useTranslation();
  const { orderTypeOptions } = useLabels();
  const filters = useListFilters(
    { orderType: '', urgent: '', urgency: '' },
    300,
    undefined,
    { persistSearchInUrl: true, keyPrefix: 'ro-sch-' },
  );
  const params = { ...filters.params, scheduled: 'scheduled' };

  return (
    <div className="space-y-4">
      <PaginatedListView<OperatorReadyOrder>
        above={
          <>
            <ListToolbar
              search={filters.search}
              onSearchChange={filters.setSearch}
              searchPlaceholder={t('tasks.operator.searchPlaceholder')}
              filters={[
                {
                  key: 'orderType',
                  label: t('orders.filters.orderType'),
                  value: filters.filters.orderType,
                  options: orderTypeOptions,
                  onChange: (value) => filters.setFilter('orderType', value),
                },
                {
                  key: 'urgent',
                  label: t('orders.filters.urgent'),
                  value: filters.filters.urgent,
                  options: [{ value: 'true', label: t('orderUrgent.badge') }],
                  onChange: (value) => filters.setFilter('urgent', value),
                },
              ]}
              onClear={filters.clearAll}
              showClear={filters.hasActiveFilters}
            />
            <FilterCountChips
              activeValue={filters.filters.urgency}
              onSelect={(value) => filters.setFilter('urgency', value)}
              items={URGENCY_FILTERS.map((key) => ({
                value: key === 'all' ? '' : key,
                label: t(`tasks.warehouse.filters.${key}`),
                count: counts
                  ? key === 'all'
                    ? counts.total
                    : counts[key]
                  : undefined,
              }))}
            />
          </>
        }
        bare
        queryKey={['orders', 'operator-ready', params]}
        url="/orders/operator-ready"
        params={params}
        emptyTitle={t('tasks.operator.emptyScheduled')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(orders) => (
          <div className="space-y-4">
            {orders.map((order) => (
              <OperatorReadyCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}

/** Ofis: yetkazishni rejalashtirish. Sexdan berish — /dispatch. */
export function ReadyOrdersPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const legacyDispatch = searchParams.get('tab') === 'dispatch';
  const [tab, setTab] = useUrlTabs('tab', READY_TABS, 'unscheduled');
  const { data: counts } = useOperatorReadyCounts();

  if (legacyDispatch) {
    return <Navigate to="/dispatch" replace />;
  }

  const tabs = [
    {
      value: 'unscheduled' as const,
      label: t('tasks.operator.tabUnscheduled'),
      count: counts?.unscheduled,
    },
    {
      value: 'scheduled' as const,
      label: t('tasks.operator.tabScheduled'),
      count: counts?.scheduled,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('tasks.operator.title')}
        description={t('tasks.operator.description')}
        icon={PackageCheck}
        help={(compact) => (
          <StaffGuideButton
            now={{ operator: 'ready' }}
            compact={compact}
            glossary="operator"
            fallback={<StatusGlossaryDialog compact={compact} variant="operator" />}
          />
        )}
      />
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            {tabs.map(({ value, label, count }) => (
              <TabsTrigger
                key={value}
                value={value}
                className={segmentTabsTrigger}
              >
                {label}
                {typeof count === 'number' && (
                  <span className={segmentTabsCountBadge}>{count}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="unscheduled" className="mt-5">
          <UnscheduledList />
        </TabsContent>
        <TabsContent value="scheduled" className="mt-5">
          <ScheduledList counts={counts?.urgency} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
