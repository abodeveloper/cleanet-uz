import type { ReactNode } from 'react';
import { Search } from 'lucide-react';
import { queryKeys } from '@/api';
import { PaginatedListView } from '@/components/common';
import { Input } from '@/components/ui/input';
import { useListFilters } from '@/hooks/useListFilters';
import { useTranslation } from '@/i18n';
import type { QueueItem } from '@/modules/orders';
import { LineList, LineSection } from './LineRows';
import { lineParam, WORK_STAGES, type Side } from './labor-query';

/** «Navbatda» — qidiruv va sahifalash bilan; xodim va ofisda qatori har xil. */
export function WaitingQueue({
  lineId,
  side,
  empty,
  hideEmpty,
  row,
}: {
  lineId: string;
  side: Side;
  empty: boolean;
  /** Tepada ish turganda pastdagi «buyum yo'q» rasmi faqat joy olardi. */
  hideEmpty: boolean;
  row: (item: QueueItem) => ReactNode;
}) {
  const { t } = useTranslation();
  const filters = useListFilters({}, 300, undefined, { persistSearchInUrl: true, keyPrefix: 'line_' });
  const params = { ...filters.params, department: side, stage: WORK_STAGES[side].waiting, ...lineParam(lineId) };
  if (empty && hideEmpty && !filters.hasActiveFilters) return null;
  return (
    <LineSection
      title={t('linePage.queue')}
      action={
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={filters.search}
            onChange={(e) => filters.setSearch(e.target.value)}
            placeholder={t('tasks.queue.searchPlaceholder')}
            aria-label={t('tasks.queue.searchPlaceholder')}
            className="bg-card pl-9"
          />
        </div>
      }
    >
      <PaginatedListView<QueueItem>
        bare
        queryKey={queryKeys.orders.workQueue(params)}
        url="/orders/items/queue"
        params={params}
        emptyTitle={t(side === 'wash' ? 'tasks.queue.emptyQueued' : 'tasks.queue.emptyPackagingQueue')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(rows) => <LineList>{rows.map(row)}</LineList>}
      </PaginatedListView>
    </LineSection>
  );
}
