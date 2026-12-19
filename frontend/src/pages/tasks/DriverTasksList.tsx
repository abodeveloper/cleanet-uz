import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { SceneIllustration } from '@/components/illustrations';
import {
  planMatchesOrder,
  routeFacts,
  routeHeadline,
  routeLateItems,
  routeOptimizeResult,
  routeOrderSource,
  type RouteEstimate,
} from '@/modules/orders/utils/driver-route-plan';
import { useDriverRoutePlan } from '@/modules/orders/hooks/useDriverRoutePlan';
import { groupByRouteDay, ROUTE_DAYS, type RouteDay } from '@/modules/orders/utils/route-day';
import {
  GripVertical,
  Loader2,
} from 'lucide-react';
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
import { RoutePlanHeader } from './RoutePlanHeader';

const URGENCY_FILTERS = ['all', 'overdue', 'today', 'upcoming'] as const;
const ROUTE_DRAG = 'application/x-cleanet-delivery-stop';

export function DriverTasksList({
  phase,
  stage,
  empty,
  hideUrgency = false,
}: {
  phase: 'pickup' | 'delivery';
  stage?: string;
  empty: string;
  /**
   * Muddat chiplari ko'rsatilmaydi — «Reja → Navbat» da ikki ro'yxat
   * ustma-ust turib, ikki qavat «Barchasi · Kechikkan · Bugun · Kelgusi»
   * berardi; ro'yxat baribir ish tartibida (kechikkan tepada).
   */
  hideUrgency?: boolean;
}) {
  const { t } = useTranslation();
  // Bajarilgan (tugatilgan) bosqichlarda vaqt bo'yicha filtr foydali
  const isHistory =
    (phase === 'pickup' && stage === 'picked_up') ||
    (phase === 'delivery' && stage === 'delivered');
  // "Ochiq navbat" va "Menga biriktirilgan" — muddat chiplari (olib kelish + yetkazish)
  const routeSortable = isDriverRouteStage(phase, stage);
  // Reysda chiplar o'rniga KUN BO'LIMLARI (bugun / ertaga / keyinroq) —
  // ikkalasi bir narsani takrorlardi. Navbatda chiplar qoladi.
  const showUrgency = !hideUrgency && (stage === 'pool' || (stage === 'assigned' && !routeSortable));
  const filters = useListFilters(
    { urgency: '', period: '', dateFrom: '', dateTo: '' },
    300,
    undefined,
    // Har bir bosqich alohida mount bo'ladi (forceMount) — URL kalitlarini izolyatsiya qilamiz
    { persistSearchInUrl: true, keyPrefix: `dt-${phase}-${stage ?? 'all'}-` },
  );
  // Reysda kun chiplari sonlari to'g'ri bo'lishi uchun hammasi bitta
  // sahifada (server chegarasi 100 — haydovchida undan ko'p ochiq ish yo'q).
  const params = {
    ...filters.params,
    phase,
    ...(stage ? { stage } : {}),
    ...(routeSortable ? { limit: 100 } : {}),
  };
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
      <PaginatedListView<DriverTask>
        above={
          <>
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
          </>
        }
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
  const [orderIds, setOrderIds] = useState(() => tasks.map((x) => x.id));
  const [dragId, setDragId] = useState<string | null>(null);
  const [optimized, setOptimized] = useState<{
    before: RouteEstimate['summary'];
    orderKey: string;
  } | null>(null);
  // Birinchi («Keyingi») manzil ochiq, qolganlari yig'ilgan; bosilgani
  // shu odatiy holatdan teskari bo'ladi.
  const [toggled, setToggled] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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
  // Reys — BUGUNNING rejasi (`route-day.ts`): ertangi buyurtma bugungi
  // zanjirga qo'shilsa kechasi «~01:11 yetib borasiz» chiqardi. Taxmin, km,
  // «Optimal tartib», «Ulgurmaysiz» faqat bugungi bo'limda.
  const groups = groupByRouteDay(ordered, phase);
  const todayTasks = groups.find((g) => g.day === 'today')?.tasks ?? [];
  // Bir vaqtda BITTA kun (foydalanuvchi tanlagan variant): «Bugun» doim,
  // qolganlari faqat buyurtma bo'lsa. Tanlangan kun bo'shab qolsa — Bugun.
  const [picked, setPicked] = useState<RouteDay>('today');
  const day: RouteDay =
    picked === 'today' || groups.some((g) => g.day === picked) ? picked : 'today';
  const nextDay = groups.find((g) => g.day !== 'today');
  const todayIds = todayTasks.map((task) => task.id);
  // Reys taxmini — EKRANDAGI tartib bo'yicha; tartib o'zgarsa qayta hisob.
  const plan = useDriverRoutePlan(phase, todayIds, todayIds.length > 0).data;
  const estimateById = new Map(
    plan?.stops.map((e) => [e.orderId, { ...e, from: plan.from }]),
  );
  const lateItems = routeLateItems(t, todayTasks, plan, phase, (iso) =>
    formatDateValue(iso, locale, { withTime: true }),
  );
  const headline = routeHeadline(t, todayTasks.length, plan);
  const facts = routeFacts(t, plan, routeOrderSource(todayTasks, phase));
  // «Optimal tartib» bosilgandagi xulosa — taxmin AYNAN yangi tartibniki
  // bo'lgandagina (oldingisi hali ko'rinib turishi mumkin).
  const optimizedResult =
    optimized &&
    plan &&
    optimized.orderKey === orderIds.join(',') &&
    planMatchesOrder(plan, todayIds)
      ? routeOptimizeResult(t, optimized.before)
      : null;

  const runOptimize = () => {
    const before = plan?.summary ?? null;
    setOptimized(null);
    optimize.mutate(undefined, {
      onSuccess: (res) => {
        if (res?.orderIds?.length) {
          setOrderIds(res.orderIds);
          if (before) setOptimized({ before, orderKey: res.orderIds.join(',') });
        }
      },
    });
  };

  /** Sudrash faqat BITTA bo'lim ichida; serverga to'liq tartib — bo'limlar ketma-ket. */
  const applyReorder = (fromId: string, toId: string) => {
    const group = groups.find((g) => g.tasks.some((x) => x.id === fromId));
    if (!group || !group.tasks.some((x) => x.id === toId)) return;
    const ids = group.tasks.map((x) => x.id);
    const moved = reorderDeliveryStopsByIndex(ids, ids.indexOf(fromId), ids.indexOf(toId));
    if (!moved) return;
    const next = groups.flatMap((g) => (g === group ? moved : g.tasks.map((x) => x.id)));
    const prev = orderIds;
    setOrderIds(next);
    setOptimized(null);
    reorder.mutate(next, {
      onError: () => setOrderIds(prev),
    });
  };

  return (
    <div className="space-y-3">
      <FilterCountChips
        activeValue={day}
        onSelect={(value) => setPicked(value as RouteDay)}
        items={ROUTE_DAYS.filter(
          (d) => d === 'today' || groups.some((g) => g.day === d),
        ).map((d) => ({
          value: d,
          label: t(`tasks.driver.routeDay.${d}`),
          count: groups.find((g) => g.day === d)?.tasks.length ?? 0,
        }))}
      />
      {day === 'today' && todayTasks.length === 0 ? (
        // Bugun reys yo'q — bo'sh ro'yxat o'rniga keyingi ish qayerdaligi.
        <div className="flex flex-col items-center rounded-xl bg-card px-4 pb-6 pt-3 text-center shadow-[var(--shadow-card)]">
          <SceneIllustration scene="noWork" className="max-w-[220px]" />
          <p className="font-semibold">{t('tasks.driver.routeTodayEmpty')}</p>
          {nextDay ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => setPicked(nextDay.day)}
            >
              {t('tasks.driver.routeGoToDay', {
                day: t(`tasks.driver.routeDay.${nextDay.day}`),
                count: nextDay.tasks.length,
              })}
            </Button>
          ) : null}
        </div>
      ) : null}
      {day !== 'today' ? (
        <InfoCallout tone="info" compact>
          {t(`tasks.driver.routeDayHint.${day}`)}
        </InfoCallout>
      ) : null}
      {day === 'today' && todayTasks.length > 0 ? (
        <RoutePlanHeader
          headline={headline}
          facts={facts}
          plan={plan}
          lateItems={lateItems}
          busy={busy}
          optimizing={optimize.isPending}
          canOptimize={todayTasks.length >= 2}
          onOptimize={runOptimize}
          optimizedResult={optimizedResult}
          onCloseOptimized={() => setOptimized(null)}
        />
      ) : null}
      {/* Hisoblanayotganda ro'yxat XIRALASHADI va ustida yozuv — ekran
          to'liq to'silmaydi (haydovchi qotib qolgandek bo'lmasin). */}
      <div className="relative">
        {optimize.isPending ? (
          <div className="pointer-events-none absolute inset-x-0 top-6 z-20 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium shadow-md dark:border-white/15">
              <Loader2 className="size-4 animate-spin text-primary" />
              {t('tasks.driver.routeOptimizing')}
            </span>
          </div>
        ) : null}
        <div
          className={cn(
            'space-y-3 transition-opacity',
            optimize.isPending && 'pointer-events-none opacity-40',
          )}
          aria-busy={optimize.isPending}
        >
      {groups
        .filter((g) => g.day === day)
        .map(({ day: groupDay, tasks: list }) => {
        const inRoute = groupDay === 'today';
        return (
          <section key={groupDay} className="space-y-3">
            {list.map((task, index) => (
            <div
              key={task.id}
              draggable={!busy && list.length > 1}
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
                applyReorder(fromId, task.id);
              }}
              className={cn(
                'group/stop relative rounded-xl transition',
                !busy && 'cursor-grab active:cursor-grabbing',
                dragId === task.id && 'opacity-60',
                overId === task.id &&
                  dragId &&
                  dragId !== task.id &&
                  'ring-2 ring-primary/40',
              )}
            >
              {/* Ushlagich kartaning ICHKI chetida va faqat hoverda: alohida
                  ustun bo'lganda kartalar sarlavhadan 20px o'ngga surilib turardi. */}
              {inRoute && list.length > 1 && !busy ? (
                <div
                  className="pointer-events-none absolute left-0.5 top-1/2 z-10 -translate-y-1/2 text-muted-foreground/60 opacity-0 transition-opacity group-hover/stop:opacity-100"
                  aria-hidden
                >
                  <GripVertical className="size-3.5" />
                </div>
              ) : null}
              <div>
                {/* Odatda: reysda «Keyingi» (birinchi) ochiq, qolgani va reysdan
                  tashqaridagilar yig'ilgan; bosilgani teskari. */}
                <DriverTaskCard
                  task={task}
                  phase={phase}
                  stage={stage}
                  routeIndex={inRoute ? index : undefined}
                  routeTotal={inRoute ? list.length : undefined}
                  routeEstimate={inRoute ? estimateById.get(task.id) : undefined}
                  expanded={
                    (inRoute ? list.length === 1 || index === 0 : false) !==
                    toggled.has(task.id)
                  }
                  onToggleExpand={
                    !inRoute || list.length > 1
                      ? () => toggle(task.id)
                      : undefined
                  }
                  outsideRoute={!inRoute}
                />
              </div>
            </div>
            ))}
          </section>
        );
      })}
        </div>
      </div>
    </div>
  );
}
