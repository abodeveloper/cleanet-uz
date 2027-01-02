import { useMemo } from 'react';
import { PackageOpen } from 'lucide-react';
import type { OperatorReadyOrder } from '@/modules/orders';
import { useOperatorReadyCounts } from '@/modules/orders';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  segmentTabsCountBadge,
} from '@/components/common';
import { WorkerGuideButton } from '@/components/guide/WorkerGuideButton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useListFilters } from '@/hooks/useListFilters';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { OperatorReadyCard } from './tasks/TaskCards';

const DISPATCH_TABS = ['all', 'driver', 'customer'] as const;
type DispatchTab = (typeof DISPATCH_TABS)[number];

/**
 * Sexdan berish — jismoniy chiqish navbati («Sexga qabul»ning jufti).
 * Tablar: barchasi | haydovchiga | mijoz olib ketadi.
 */
export function DispatchPage() {
  const { t } = useTranslation();
  const { orderTypeOptions } = useLabels();
  const [tab, setTab] = useUrlTabs('tab', DISPATCH_TABS, 'all');
  const { data: counts } = useOperatorReadyCounts();
  const filters = useListFilters(
    { orderType: '', urgent: '' },
    300,
    undefined,
    { persistSearchInUrl: true, keyPrefix: 'disp-' },
  );

  const params = useMemo(() => {
    const base = { ...filters.params, scheduled: 'dispatch' as const };
    if (tab === 'all') return base;
    return { ...base, deliveryMode: tab };
  }, [filters.params, tab]);

  const tabs: { value: DispatchTab; label: string; count?: number }[] = [
    {
      value: 'all',
      label: t('tasks.dispatchPage.tab.all'),
      count: counts?.dispatch,
    },
    {
      value: 'driver',
      label: t('tasks.dispatchPage.tab.driver'),
      count: counts?.dispatchDriver,
    },
    {
      value: 'customer',
      label: t('tasks.dispatchPage.tab.customer'),
      count: counts?.dispatchCustomer,
    },
  ];

  const emptyTitle =
    tab === 'customer'
      ? t('tasks.dispatchPage.emptyCustomer')
      : tab === 'driver'
        ? t('tasks.dispatchPage.emptyDriver')
        : t('tasks.operator.emptyDispatch');

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('tasks.dispatchPage.title')}
        description={t('tasks.dispatchPage.description')}
        icon={PackageOpen}
        help={(compact) => <WorkerGuideButton now="dispatch" compact={compact} />}
      />

      <div className={segmentTabsShell}>
        <Tabs value={tab} onValueChange={(v) => setTab(v as DispatchTab)}>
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
        </Tabs>
      </div>

      <PaginatedListView<OperatorReadyOrder>
        above={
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
        }
        bare
        queryKey={['orders', 'operator-ready', params]}
        url="/orders/operator-ready"
        params={params}
        emptyTitle={emptyTitle}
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
