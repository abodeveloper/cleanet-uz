import { useListFilters } from '@/hooks/useListFilters';
import { queryKeys } from '@/api';
import {
  PaginatedListView,
  ListToolbar,
  DateRangeFilter, FilterCountChips } from '@/components/common';
import type { DriverTask } from '@/modules/orders';
import { useDeliveryUrgencyCounts } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { DriverTaskCard } from './TaskCards';

const URGENCY_FILTERS = ['all', 'overdue', 'today', 'upcoming'] as const;

export function DriverTasksList({
  phase,
  stage,
  empty}: {
  phase: 'pickup' | 'delivery';
  stage?: string;
  empty: string;
}) {
  const { t } = useTranslation();
  // Bajarilgan (tugatilgan) bosqichlarda vaqt bo'yicha filtr foydali
  const isHistory =
    (phase === 'pickup' && stage === 'picked_up') ||
    (phase === 'delivery' && stage === 'delivered');
  // "Ochiq navbat" va "Menga biriktirilgan" — muddat chiplari (olib kelish + yetkazish)
  const showUrgency = stage === 'pool' || stage === 'assigned';
  const filters = useListFilters(
    { urgency: '', period: '', dateFrom: '', dateTo: '' },
    300,
    undefined,
    // Har bir bosqich alohida mount bo'ladi (forceMount) — URL kalitlarini izolyatsiya qilamiz
    { persistSearchInUrl: true, keyPrefix: `dt-${phase}-${stage ?? 'all'}-` },
  );
  const params = { ...filters.params, phase, ...(stage ? { stage } : {}) };
  const dateRangeValue = {
    period: filters.filters.period,
    dateFrom: filters.filters.dateFrom,
    dateTo: filters.filters.dateTo};

  // Chip sonlari — muddatdan mustaqil (faqat phase/stage bo'yicha)
  const { data: counts } = useDeliveryUrgencyCounts(
    { phase, ...(stage ? { stage } : {}) },
    showUrgency,
  );

  return (
    <div className="space-y-4">
      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t('tasks.driver.searchPlaceholder')}
        dateFilter={
          isHistory ? (
            <DateRangeFilter value={dateRangeValue} onChange={filters.setFilters} label={t('common.dateFilter.byDone')} />
          ) : undefined
        }
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />
      {showUrgency && (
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
              : undefined}))}
        />
      )}
      <PaginatedListView<DriverTask>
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
            {tasks.map((task, index) => (
              <DriverTaskCard
                key={task.id}
                task={task}
                phase={phase}
                stage={stage}
                routeIndex={
                  phase === 'delivery' && stage === 'in_van' ? index : undefined
                }
                routeTotal={
                  phase === 'delivery' && stage === 'in_van'
                    ? tasks.length
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}
