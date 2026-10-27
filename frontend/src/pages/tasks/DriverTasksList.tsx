import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { Clock, GripVertical, Route } from 'lucide-react';
import { useListFilters } from '@/hooks/useListFilters';
import { queryKeys } from '@/api';
import {
  PaginatedListView,
  ListToolbar,
  DateRangeFilter,
  FilterCountChips,
  InfoCallout,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import type { DriverTask } from '@/modules/orders';
import {
  useDeliveryUrgencyCounts,
  useOptimizeDriverStops,
  useReorderDriverStops,
} from '@/modules/orders';
import {
  isDriverRouteStage,
  reorderDeliveryStopsByIndex,
} from '@/modules/orders/utils/delivery-route';
import { useTranslation } from '@/i18n';
import { formatDateValue } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { DriverTaskCard } from './TaskCards';

const URGENCY_FILTERS = ['all', 'overdue', 'today', 'upcoming'] as const;
const ROUTE_DRAG = 'application/x-cleanet-delivery-stop';

export function DriverTasksList({
  phase,
  stage,
  empty,
}: {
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
  const routeSortable = isDriverRouteStage(phase, stage);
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
    dateTo: filters.filters.dateTo,
  };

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
              : undefined,
          }))}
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
        {(tasks) =>
          routeSortable ? (
            <DeliveryRouteSortableList tasks={tasks} phase={phase} stage={stage} />
          ) : (
            <div className="space-y-4">
              {tasks.map((task) => (
                <DriverTaskCard
                  key={task.id}
                  task={task}
                  phase={phase}
                  stage={stage}
                />
              ))}
            </div>
          )
        }
      </PaginatedListView>
    </div>
  );
}

function DeliveryRouteSortableList({
  tasks,
  phase,
  stage,
}: {
  tasks: DriverTask[];
  phase: 'pickup' | 'delivery';
  stage?: string;
}) {
  const { t, locale } = useTranslation();
  const reorder = useReorderDriverStops(phase);
  const optimize = useOptimizeDriverStops(phase);
  // Optimal tartibdan keyin kelishilgan vaqtga ulgurmaydiganlar — haydovchi
  // mijozga oldindan qo'ng'iroq qilsin.
  const [late, setLate] = useState<
    NonNullable<
      Awaited<ReturnType<typeof optimize.mutateAsync>>['late']
    >
  >([]);
  const [orderIds, setOrderIds] = useState(() => tasks.map((x) => x.id));
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const busy = reorder.isPending || optimize.isPending;

  useEffect(() => {
    setOrderIds(tasks.map((x) => x.id));
  }, [tasks]);

  const byId = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks],
  );
  const ordered = orderIds
    .map((id) => byId.get(id))
    .filter((task): task is DriverTask => Boolean(task));

  const applyReorder = (fromIndex: number, toIndex: number) => {
    const next = reorderDeliveryStopsByIndex(orderIds, fromIndex, toIndex);
    if (!next) return;
    const prev = orderIds;
    setOrderIds(next);
    // Haydovchi tartibni o'zi o'zgartirdi — eski hisob endi to'g'ri emas.
    setLate([]);
    reorder.mutate(next, {
      onError: () => setOrderIds(prev),
    });
  };

  return (
    <div className="space-y-3">
      {ordered.length > 1 ? (
        <div className="space-y-2">
          <InfoCallout tone="info" icon={GripVertical}>
            {t(
              phase === 'pickup'
                ? 'tasks.driver.routeDragHintPickup'
                : 'tasks.driver.routeDragHint',
            )}
          </InfoCallout>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            disabled={busy}
            onClick={() =>
              optimize.mutate(undefined, {
                onSuccess: (res) => {
                  if (res?.orderIds?.length) setOrderIds(res.orderIds);
                  setLate(res?.late ?? []);
                },
              })
            }
          >
            <Route className="size-4" />
            {t('tasks.driver.routeOptimize')}
          </Button>
          {late.length > 0 ? (
            <InfoCallout
              tone="warning"
              icon={Clock}
              title={t('tasks.driver.routeLateTitle')}
            >
              <ul className="space-y-0.5">
                {late.map((x) => (
                  <li key={x.orderId}>
                    {t('tasks.driver.routeLateLine', {
                      number: x.orderNumber,
                      agreed: formatDateValue(x.scheduledAt, locale, {
                        withTime: true,
                      }),
                      eta: formatDateValue(x.etaAt, locale, { withTime: true }),
                    })}
                  </li>
                ))}
              </ul>
            </InfoCallout>
          ) : null}
        </div>
      ) : null}
      {ordered.map((task, index) => (
        <div
          key={task.id}
          draggable={!busy}
          onDragStart={(e: DragEvent) => {
            e.dataTransfer.setData(ROUTE_DRAG, task.id);
            e.dataTransfer.effectAllowed = 'move';
            setDragId(task.id);
          }}
          onDragEnd={() => {
            setDragId(null);
            setOverId(null);
          }}
          onDragOver={(e: DragEvent) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (overId !== task.id) setOverId(task.id);
          }}
          onDragLeave={() => {
            if (overId === task.id) setOverId(null);
          }}
          onDrop={(e: DragEvent) => {
            e.preventDefault();
            const fromId = e.dataTransfer.getData(ROUTE_DRAG) || dragId;
            setDragId(null);
            setOverId(null);
            if (!fromId || fromId === task.id) return;
            const fromIndex = orderIds.indexOf(fromId);
            const toIndex = orderIds.indexOf(task.id);
            applyReorder(fromIndex, toIndex);
          }}
          className={cn(
            'relative rounded-xl transition',
            !busy && 'cursor-grab active:cursor-grabbing',
            dragId === task.id && 'opacity-60',
            overId === task.id &&
              dragId &&
              dragId !== task.id &&
              'ring-2 ring-primary/40',
          )}
        >
          <div
            className="pointer-events-none absolute left-2 top-3 z-10 text-muted-foreground/70"
            aria-hidden
          >
            <GripVertical className="size-4" />
          </div>
          <div className={cn(ordered.length > 1 && 'pl-5')}>
            <DriverTaskCard
              task={task}
              phase={phase}
              stage={stage}
              routeIndex={index}
              routeTotal={ordered.length}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
