import { Archive } from 'lucide-react';
import type { WarehouseOrder } from '@/modules/orders';
import { useWarehouseCounts } from '@/modules/orders';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  FilterCountChips,
} from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { useTranslation } from '@/i18n';
import { useAuthStore } from '@/stores/auth-store';
import { WarehouseCard } from './tasks/WarehouseCards';

const URGENCY_FILTERS = ['all', 'overdue', 'today', 'upcoming'] as const;

export function WarehousePage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const isPackager = role === 'packager';

  // Qadoqlovchi faqat "omborga qo'yish kutilayotgan" buyurtmalarni ko'radi.
  const initialStatus = isPackager ? 'pending_storage' : '';
  const filters = useListFilters(
    { status: initialStatus, urgency: '' },
    300,
    undefined,
    { persistSearchInUrl: true },
  );

  // Sonlar faqat holat bo'yicha (muddat chiplaridan mustaqil).
  const { data: counts } = useWarehouseCounts({
    status: filters.filters.status || undefined,
  });

  const statusOptions = [
    { value: '', label: t('tasks.warehouse.filterAll') },
    { value: 'pending_storage', label: t('orderStatus.pending_storage') },
    { value: 'in_storage', label: t('orderStatus.in_storage') },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('tasks.warehouse.title')}
        description={t('tasks.warehouse.description')}
        icon={Archive}
      />
      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t('tasks.warehouse.searchPlaceholder')}
        filters={
          isPackager
            ? []
            : [
                {
                  key: 'status',
                  label: t('common.fields.status'),
                  value: filters.filters.status,
                  options: statusOptions,
                  onChange: (value) => filters.setFilter('status', value),
                },
              ]
        }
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

      <PaginatedListView<WarehouseOrder>
        bare
        queryKey={['orders', 'warehouse', filters.params]}
        url="/orders/warehouse"
        params={filters.params}
        emptyTitle={t('tasks.warehouse.empty')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(orders) => (
          <div className="space-y-4">
            {orders.map((order) => (
              <WarehouseCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}
