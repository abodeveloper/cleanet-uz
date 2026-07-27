import { PaginatedListView, ListToolbar, DateRangeFilter, DateRangeChips } from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { queryKeys } from '@/api';
import type { QueueItem } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { QueueItemCard } from './TaskCards';

export function WorkQueueStagePanel({
  stage,
  empty,
}: {
  stage: string;
  empty: string;
}) {
  const { t } = useTranslation();
  // Bajarilgan (done) bosqichda tugatilgan sana bo'yicha filtr foydali
  const isHistory = stage === 'done';
  const filters = useListFilters({ period: '', dateFrom: '', dateTo: '' }, 300, undefined, {
    persistSearchInUrl: true,
    keyPrefix: `wq-${stage}-`,
  });
  const dateRangeValue = {
    period: filters.filters.period,
    dateFrom: filters.filters.dateFrom,
    dateTo: filters.filters.dateTo,
  };

  return (
    <div className="space-y-4">
      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t('tasks.queue.searchPlaceholder')}
        dateFilter={
          isHistory ? (
            <DateRangeFilter value={dateRangeValue} onChange={filters.setFilters} label={t('common.dateFilter.byDone')} />
          ) : undefined
        }
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />
      {isHistory && (
        <DateRangeChips value={dateRangeValue} onChange={filters.setFilters} />
      )}
      <PaginatedListView<QueueItem>
        bare
        queryKey={queryKeys.orders.workQueue({ ...filters.params, stage })}
        url="/orders/items/queue"
        params={{ ...filters.params, stage }}
        emptyTitle={empty}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(items) => (
          <div className="space-y-4">
            {items.map((item) => (
              <QueueItemCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}
