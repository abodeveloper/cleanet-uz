import { queryKeys } from '@/api';
import { DateRangeChips, DateRangeFilter, ListToolbar, PaginatedListView } from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { useTranslation } from '@/i18n';
import type { OnSiteTask } from '@/modules/orders';
import { OnSiteTaskCard } from './OnSiteTaskCard';

export function OnSiteTasksList({
  stage,
  empty,
}: {
  stage: string;
  empty: string;
}) {
  const { t } = useTranslation();
  const isHistory = stage === 'done';
  const filters = useListFilters(
    { period: '', dateFrom: '', dateTo: '' },
    300,
    undefined,
    { persistSearchInUrl: true, keyPrefix: `ost-${stage}-` },
  );
  const params = { ...filters.params, phase: 'on_site', stage };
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
        searchPlaceholder={t('tasks.onSite.searchPlaceholder')}
        dateFilter={
          isHistory ? (
            <DateRangeFilter
              value={dateRangeValue}
              onChange={filters.setFilters}
              label={t('common.dateFilter.byDone')}
            />
          ) : undefined
        }
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />
      {isHistory && (
        <DateRangeChips value={dateRangeValue} onChange={filters.setFilters} />
      )}
      <PaginatedListView<OnSiteTask>
        bare
        queryKey={queryKeys.orders.myTasks(params)}
        url="/orders/my-tasks"
        params={params}
        emptyTitle={empty}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(tasks) => (
          <div className="space-y-4">
            {tasks.map((task) => (
              <OnSiteTaskCard key={task.id} task={task} stage={stage} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}
