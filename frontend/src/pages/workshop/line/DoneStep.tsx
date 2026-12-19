import { queryKeys } from '@/api';
import { DateRangeFilter, ListToolbar, PaginatedListView } from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { useFormatDate, useTranslation } from '@/i18n';
import type { QueueItem } from '@/modules/orders';
import { laborFacts } from './labor-facts';
import { lineParam, type Side } from './labor-query';
import { LineList, LineRow, PersonTag } from './LineRows';

/** Ofis: shu bo'limda bajarilgan yuvish yoki qadoqlash — hamma xodimniki. */
export function DoneStep({ lineId, side }: { lineId: string; side: Side }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const filters = useListFilters({ period: '', dateFrom: '', dateTo: '' }, 300, undefined, {
    persistSearchInUrl: true,
    keyPrefix: 'done_',
  });
  const { period, dateFrom, dateTo } = filters.filters;
  const params = { ...filters.params, department: side, stage: 'done', ...lineParam(lineId) };
  return (
    <div className="space-y-4">
      <PaginatedListView<QueueItem>
        above={
          <ListToolbar
            search={filters.search}
            onSearchChange={filters.setSearch}
            searchPlaceholder={t('tasks.queue.searchPlaceholder')}
            dateFilter={
              <DateRangeFilter value={{ period, dateFrom, dateTo }} onChange={filters.setFilters} label={t('common.dateFilter.byDone')} />
            }
            onClear={filters.clearAll}
            showClear={filters.hasActiveFilters}
          />
        }
        bare
        queryKey={queryKeys.orders.workQueue(params)}
        url="/orders/items/queue"
        params={params}
        emptyTitle={t('tasks.queue.emptyDone')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(rows) => (
          <LineList>
            {rows.map((item) => {
              const team = (side === 'wash' ? item.washers : item.packagers) ?? [];
              return (
                <LineRow key={item.id} item={laborFacts(item, t)}>
                  <PersonTag name={team.map((m) => m.workerName).join(', ') || '—'} />
                  {item.completedAt ? (
                    <span className="text-sm tabular-nums text-muted-foreground">{formatDateTime(item.completedAt)}</span>
                  ) : null}
                </LineRow>
              );
            })}
          </LineList>
        )}
      </PaginatedListView>
    </div>
  );
}
