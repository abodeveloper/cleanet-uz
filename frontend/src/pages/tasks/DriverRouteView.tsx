import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Banknote,
  GripVertical,
  Loader2,
  MapPin,
  PhoneCall,
} from 'lucide-react';
import { queryKeys } from '@/api';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTasksSummary, type DriverTask } from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import {
  useDriverRoute,
  useOptimizeDriverRoute,
  useReorderDriverRoute,
} from '@/modules/orders/hooks/useDriverRoute';
import { useDriverRoutePlan } from '@/modules/orders/hooks/useDriverRoutePlan';
import { useDriverTrip } from '@/modules/orders/hooks/useDriverTrip';
import { useActiveDriverStop } from '@/modules/orders/hooks/useActiveDriverStop';
import {
  planMatchesOrder,
  routeFacts,
  routeHeadline,
  routeLateItems,
  routeOptimizeResult,
  type RouteEstimate,
} from '@/modules/orders/utils/driver-route-plan';
import { routeStopKey } from '@/modules/orders/utils/driver-trip';
import {
  driverVanCounts,
  driverWorkshopLoadVisible,
  isDriverDayDone,
} from '@/modules/orders/utils/driver-now';
import { reorderDeliveryStopsByIndex } from '@/modules/orders/utils/delivery-route';
import { groupSameVisits } from '@/modules/orders/utils/same-spot';
import { useTranslation } from '@/i18n';
import { formatDateValue } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { SceneIllustration, driverIdleScene, driverVanScene } from '@/components/illustrations';
import { RoutePlanHeader } from './RoutePlanHeader';
import { WorkshopStopCard } from './WorkshopStopCard';
import { WORKSHOP_STOP_KEY } from '@/modules/orders/utils/workshop-stop';
import { DriverTaskCard } from './TaskCards';

type Phase = 'pickup' | 'delivery';
interface Stop {
  key: string;
  phase: Phase;
  task: DriverTask;
  /** Kartadagi amallar shu bosqichdagidek («Menda» — sexdan berish). */
  stage: string;
}
/** Reys qatori — buyurtma yoki SEX to'xtashi (gilamlarni olish). */
type Entry = Stop | { key: typeof WORKSHOP_STOP_KEY; workshop: true };
const isStop = (e: Entry): e is Stop => !('workshop' in e);

/** Sudrash MIME — eski yetkazish reyisi bilan aralashmasin. */
const ROUTE_DRAG = 'application/x-cleanet-mixed-route-stop';

/** Tur tablaridagi reys bosqichlari — shu buyurtmalar bugungi reysga kiradi. */
const PICKUP_PARAMS = { phase: 'pickup', stage: 'assigned', limit: 100 };
const DELIVERY_PARAMS = { phase: 'delivery', stage: 'in_van', limit: 100 };
/** Bugun yetkaziladi, gilam hali SEXDA («Menda») — sex to'xtashidan keyin. */
const HELD_PARAMS = { phase: 'delivery', stage: 'assigned', limit: 100 };

/**
 * «Bugungi reys» — olib kelish va yetkazish BITTA ro'yxatda. Haydovchi
 * tartibni o'zi tanlaydi (avval yetkazish / aralash / avval olib kelish) va
 * istalgan payt almashtiradi — navbat serverda qayta quriladi. Navbat va
 * taxmin `DriverRouteService` dan (bugungi manzillar, faol mijozsiz);
 * kartalar — tur tablaridagi o'sha kartalar, ustida tur belgisi.
 */
export function DriverRouteView({ view }: { view: 'current' | 'next' | 'plan' | 'work' }) {
  // «Reja» sahifasining o'zida «… Reja da» deb yo'llamaymiz.
  const onPlanPage = useLocation().pathname.startsWith('/tasks/plan');
  // «work» — «Hozir» ekranining yagona ro'yxati: hozirgi ish (yoki reysning
  // birinchisi) tepada, ostida bugungi reysning qolgani va taxminiylar.
  const isWork = view === 'work';
  const isCurrent = view === 'current' || isWork;
  const { t, locale } = useTranslation();
  const duty = useMyDuty().data;
  const dutyActive = isDutyActive(duty);
  const routeQuery = useDriverRoute();
  const route = routeQuery.data;
  const pickups = useQuery({
    queryKey: queryKeys.orders.myTasks(PICKUP_PARAMS),
    queryFn: () => ordersApi.getMyDriverTasks(PICKUP_PARAMS),
  });
  const deliveries = useQuery({
    queryKey: queryKeys.orders.myTasks(DELIVERY_PARAMS),
    queryFn: () => ordersApi.getMyDriverTasks(DELIVERY_PARAMS),
  });
  const held = useQuery({
    queryKey: queryKeys.orders.myTasks(HELD_PARAMS),
    queryFn: () => ordersApi.getMyDriverTasks(HELD_PARAMS),
  });
  const current = useActiveDriverStop();
  const summary = useTasksSummary().data;
  const vanCounts = driverVanCounts(summary?.driverStages);
  const vanPickups = summary?.driverStages?.pickup?.in_van ?? 0;
  const tripData = useDriverTrip().data;
  const tripStarted = Boolean(tripData?.trip);
  const tripMode = tripData?.mode;
  const reorder = useReorderDriverRoute();
  const optimize = useOptimizeDriverRoute();

  const byKey = useMemo(() => {
    const map = new Map<string, Stop>();
    for (const task of deliveries.data?.data ?? []) {
      const key = routeStopKey('delivery', task.id);
      map.set(key, { key, phase: 'delivery', task, stage: 'in_van' });
    }
    for (const task of held.data?.data ?? []) {
      const key = routeStopKey('delivery', task.id);
      map.set(key, { key, phase: 'delivery', task, stage: 'assigned' });
    }
    for (const task of pickups.data?.data ?? []) {
      const key = routeStopKey('pickup', task.id);
      map.set(key, { key, phase: 'pickup', task, stage: 'assigned' });
    }
    return map;
  }, [pickups.data, deliveries.data, held.data]);

  // Ekrandagi navbat — server tartibi; surish darrov ko'rinsin.
  const serverOrder = route?.order.join(',') ?? '';
  const [keys, setKeys] = useState<string[]>([]);
  useEffect(() => {
    setKeys(route?.order ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverOrder]);
  const entries: Entry[] = keys.flatMap((k): Entry[] => {
    if (k === WORKSHOP_STOP_KEY) return [{ key: WORKSHOP_STOP_KEY, workshop: true }];
    const stop = byKey.get(k);
    return stop ? [stop] : [];
  });
  const stops = entries.filter(isStop);
  // Sex to'xtashida olinadiganlar — undan KEYIN turgan «Menda» yetkazishlar.
  const heldTasks = stops.filter((s) => s.stage === 'assigned' && s.phase === 'delivery').map((s) => s.task);
  const stopKeys = entries.map((e) => e.key);
  const entryIds = entries.map((e) => (isStop(e) ? e.task.id : WORKSHOP_STOP_KEY));
  const phaseById = new Map(stops.map((s) => [s.task.id, s.phase]));
  // Gibrid reys: taxminiy / nuqtasiz olib kelishlar reysda EMAS (vaqt va
  // tartib yo'q) — ostida «Bugun olib kelinadi» ro'yxati.
  const looseStops = (route?.loose ?? [])
    .map((k) => byKey.get(k))
    .filter((x): x is Stop => Boolean(x));

  const plan = useDriverRoutePlan('mixed', stopKeys, stopKeys.length > 0).data;
  const estimateById = new Map(plan?.stops.map((e) => [e.orderId, { ...e, from: plan.from }]));
  const tasks = stops.map((s) => s.task);
  // Ish kuni ochilmaganda — faqat buyurtmalar ro'yxati («Bugungi reja»),
  // safar ETA / optimal tartib chalkashtirmasin.
  const headline = dutyActive
    ? routeHeadline(t, stops.length, plan)
    : {
        title: t('tasks.driver.routeTitlePlan', { count: stops.length }),
        finish: null,
      };
  const facts = routeFacts(t, plan, route?.manual ? 'custom' : 'default');
  const lateItems = routeLateItems(t, tasks, plan, (task) => phaseById.get(task.id) ?? 'pickup', (iso) =>
    formatDateValue(iso, locale, { withTime: true }),
  );

  const [optimized, setOptimized] = useState<{
    before: RouteEstimate['summary'];
    orderKey: string;
  } | null>(null);
  const optimizedResult =
    optimized && plan && optimized.orderKey === keys.join(',') && planMatchesOrder(plan, entryIds)
      ? routeOptimizeResult(t, optimized.before)
      : null;
  const busy = reorder.isPending || optimize.isPending;

  const runOptimize = () => {
    const before = plan?.summary ?? null;
    setOptimized(null);
    optimize.mutate(undefined, {
      onSuccess: (res) => {
        const next = (res as { order?: string[] } | undefined)?.order;
        if (next?.length) {
          setKeys(next);
          if (before) setOptimized({ before, orderKey: next.join(',') });
        }
      },
    });
  };

  const tripPaused = tripMode === 'paused';
  // Yuklashda (sex birinchi) sudrash yo'q — ish «Qabul qildim»; tartib reysda.
  const workshopLeading = !current && entries[0]?.key === WORKSHOP_STOP_KEY;
  const canDrag =
    !busy && !tripPaused && stops.length > 1 && dutyActive && !(isCurrent && workshopLeading);

  const commitOrder = (next: string[]) => {
    const prev = keys;
    setKeys(next);
    setOptimized(null);
    reorder.mutate(next, { onError: () => setKeys(prev) });
  };

  const move = (index: number, direction: 'up' | 'down') => {
    if (tripPaused) return;
    const to = direction === 'up' ? index - 1 : index + 1;
    if (to < 0 || to >= stopKeys.length) return;
    // Sex to'xtashi orqali o'tib bo'lmaydi: sexdan olinadigan sexdan oldin
    // bo'lolmaydi, qolganini esa server bosqichi bo'yicha qaytaradi.
    if (stopKeys[to] === WORKSHOP_STOP_KEY || stopKeys[index] === WORKSHOP_STOP_KEY) return;
    const next = [...stopKeys];
    [next[index], next[to]] = [next[to], next[index]];
    commitOrder(next);
  };

  /** Sudrab tashlash — sex to'xtashi orqali o'tmaydi (↑/↓ bilan bir xil). */
  const applyDrag = (fromKey: string, toKey: string) => {
    if (!canDrag || fromKey === toKey) return;
    if (fromKey === WORKSHOP_STOP_KEY || toKey === WORKSHOP_STOP_KEY) return;
    const from = stopKeys.indexOf(fromKey);
    const to = stopKeys.indexOf(toKey);
    const moved = reorderDeliveryStopsByIndex(stopKeys, from, to);
    if (!moved) return;
    commitOrder(moved);
  };

  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);

  // Birinchi («Keyingi») manzil ochiq, qolganlari yig'ilgan; bosilgani teskari.
  const [toggled, setToggled] = useState<Set<string>>(() => new Set());
  const toggle = (key: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const loading =
    routeQuery.isLoading || pickups.isLoading || deliveries.isLoading || held.isLoading;
  if (loading) {
    return <LoadingState />;
  }

  // «Hozir» — yo'lda yoki mijoz oldida turgan buyurtma. Reys uni o'z ichiga
  // olmaydi (u tugagan joydan hisoblanadi), shuning uchun alohida, tepada.
  const now = current ? (
    <section className="space-y-2">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/60 motion-reduce:hidden" />
          <span className="relative inline-flex size-2 rounded-full bg-primary" />
        </span>
        {t('tasks.driver.routeNow.title')}
        <span className="font-normal text-muted-foreground">
          · {t(stops.length > 0 ? 'tasks.driver.routeNow.hint' : 'tasks.driver.routeNow.last')}
        </span>
      </p>
      <DriverTaskCard task={current.task} phase={current.phase} stage="en_route" showPhase />
    </section>
  ) : null;

  // Yuklash: sex sarlavhasi + olinadiganlarning ODDIY kartalari.
  // Mashinadagilar (`in_van`) bu yerda emas — «Mashinamda».
  const workshopFirst = !current && entries[0]?.key === WORKSHOP_STOP_KEY;
  /** Sexdan olish — reys raqami/↑↓ yo‘q; inventar + «olib kelishga ketaman». */
  const inLoadPhase = isCurrent && workshopFirst;
  const returning = tripMode === 'returning';
  const loadVisible = workshopFirst
    ? driverWorkshopLoadVisible(entries, {
        isWorkshop: (e) => e.key === WORKSHOP_STOP_KEY,
        isPendingLoad: (e) => isStop(e) && e.phase === 'delivery' && e.stage === 'assigned',
      })
    : null;
  const loadKeys = loadVisible ? new Set(loadVisible.map((e) => e.key)) : null;
  const head = current ? [] : (loadVisible ?? entries.slice(0, 1));
  const rest = loadKeys
    ? entries.filter((e) => !loadKeys.has(e.key))
    : // Hozirgi mijoz bo'lsa u tepada alohida turadi, reysning birinchisi
      // emas — ilgari u ikkala tabda ham ko'rinmay qolardi.
      current
      ? entries
      : entries.slice(1);
  const visible = isCurrent ? head : view === 'next' ? rest : entries;

  const looseSection =
    looseStops.length > 0 ? (
      <section className="space-y-2">
        <div className="space-y-0.5 px-1">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <PhoneCall className="size-4 shrink-0 text-primary" />
            {t('tasks.driver.looseTitle', { count: looseStops.length })}
          </p>
          <p className="text-xs text-muted-foreground">{t('tasks.driver.looseHint')}</p>
        </div>
        {looseStops.map((stop) => (
          <DriverTaskCard
            key={stop.key}
            task={stop.task}
            phase={stop.phase}
            stage={stop.stage}
            expanded={toggled.has(stop.key)}
            onToggleExpand={() => toggle(stop.key)}
            showPhase
          />
        ))}
      </section>
    ) : null;

  // Mashinada gilam bo'lsa — yuklangan mashina rasmi (bo'sh mashina yolg'on bo'lardi).
  const vanScene = isCurrent ? driverVanScene(vanCounts.total) : null;
  const nextEmpty = vanScene ? (
    <Card className="flex flex-col items-center gap-1 px-4 pb-5 pt-3 text-center">
      <SceneIllustration scene={vanScene} className="max-w-[260px]" />
      <p className="text-base font-semibold">{t('tasks.driver.nowScreen.noNext')}</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        {t('tasks.driver.nowScreen.vanLink', { count: vanCounts.total })}
      </p>
    </Card>
  ) : (
    <Card className="flex flex-col items-center gap-1 px-4 pb-5 pt-3 text-center">
      <SceneIllustration scene="noWork" className="max-w-[220px]" />
      <p className="text-base font-semibold">{t('tasks.driver.nowScreen.noNext')}</p>
    </Card>
  );

  // Sexga qaytayotganda hozirgi ish — topshirish, keyingi mijoz emas.
  if (isCurrent && !current && returning && vanPickups > 0) {
    return <WorkshopStopCard index={0} tasks={[]} handover={vanPickups} canHandOver />;
  }

  if (entries.length === 0) {
    const scene = driverIdleScene({
      dutyActive,
      dutyEnded: Boolean(duty?.endedAt),
      dayDone: isDriverDayDone({
        dutyActive,
        hasActive: Boolean(current),
        routeCount: 0,
        vanCount: vanCounts.total,
      }),
      doneToday: duty?.doneToday ?? 0,
    });
    const empty = (
      <Card className="flex flex-col items-center gap-1 px-4 pb-5 pt-3 text-center">
        <SceneIllustration scene={scene} className="max-w-[260px]" />
        <p className="text-base font-semibold">
          {scene === 'dayDone'
            ? t('tasks.driver.nowScreen.doneTitle')
            : scene === 'dutyStart'
              ? t('dispatch.duty.notStarted')
              : t('tasks.driver.nowScreen.noWorkTitle')}
        </p>
        <p className="max-w-sm text-sm text-muted-foreground">
          {scene === 'dayDone'
            ? t('tasks.driver.nowScreen.doneHint')
            : scene === 'dutyStart'
              ? t('tasks.driver.nowScreen.startHint')
              : onPlanPage
                ? t('tasks.driver.nowScreen.noWorkHint')
                : `${t('tasks.driver.nowScreen.noWorkHint')} ${t('tasks.driver.routeMixedEmptyHint')}`}
        </p>
        {scene === 'dayDone' ? (
          <Button asChild variant="outline" size="sm" className="mt-3">
            <Link to="/my-cash">
              <Banknote className="size-4" />
              {t('tasks.driver.nowScreen.cash')}
            </Link>
          </Button>
        ) : null}
      </Card>
    );
    if (looseSection) {
      // Reys bo'sh, lekin taxminiy olib kelishlar bor — kunning ishi shular.
      if (view === 'current' && now) return now;
      return (
        <div className="space-y-3">
          {view === 'plan' || isWork ? now : null}
          {looseSection}
        </div>
      );
    }
    if (view === 'next') return nextEmpty;
    return isCurrent ? (now ?? (vanCounts.total > 0 ? nextEmpty : empty)) : empty;
  }

  if (view === 'next' && visible.length === 0 && !looseSection) return nextEmpty;

  // «Hozir» da faqat BIRINCHI manzil ochiq; «Reja» / «Keyingi» — hammasi yig'ilgan
  // (bosilganda ochiladi). Ilgari `isCurrent && !current` hamma kartaga
  // berilgani uchun sexdan keyingi «Menda» lar ham ochiq turardi.
  const defaultOpenKey =
    isCurrent && !current ? (visible.find(isStop)?.key ?? null) : null;

  const renderVisits = (list: Entry[]) =>
    groupSameVisits(list, (e) =>
            isStop(e)
              ? {
                  lat: e.task.customer?.locationLat ?? null,
                  lng: e.task.customer?.locationLng ?? null,
                }
              : null,
          ).map((visit) => {
            const cards = visit.map((entry) => {
              const index = entries.indexOf(entry);
              if (!isStop(entry)) {
                return (
                  <WorkshopStopCard
                    key={entry.key}
                    index={index}
                    hideStopNumber={inLoadPhase}
                    tasks={heldTasks}
                    handover={vanPickups}
                    canHandOver={isCurrent && index === 0 && !current}
                    // «Mashina to‘ldi» — faqat mashinada yuk bo‘lganda (sig‘im).
                    // «Olib kelishga ketaman» — yetkazishlarni olmasdan chiqish;
                    // mashina bo‘sh/to‘liqligidan QAT’I (olib kelish uchun ketishi mumkin).
                    canMarkFull={
                      isCurrent && !current && heldTasks.length > 0 && vanCounts.total > 0
                    }
                    canSkip={isCurrent && !current && heldTasks.length > 0}
                    estimate={estimateById.get(WORKSHOP_STOP_KEY)}
                  />
                );
              }
              const stop = entry;
              const openByDefault = stop.key === defaultOpenKey;
              // Yuklash bosqichi — inventar, reys tartibi emas (1, 2…).
              const card = (
                <DriverTaskCard
                  task={stop.task}
                  phase={stop.phase}
                  stage={stop.stage}
                  routeIndex={inLoadPhase ? undefined : index}
                  routeTotal={inLoadPhase ? undefined : entries.length}
                  routeEstimate={
                    inLoadPhase ? undefined : estimateById.get(stop.task.id)
                  }
                  expanded={openByDefault !== toggled.has(stop.key)}
                  onToggleExpand={
                    entries.length > 1 ? () => toggle(stop.key) : undefined
                  }
                  onRouteMove={
                    !inLoadPhase && canDrag ? (dir) => move(index, dir) : undefined
                  }
                  showPhase
                />
              );
              // Sudrash — eski yetkazish reyisidagi ⠿ ushlagich; sex qatori emas.
              return (
                <div
                  key={stop.key}
                  draggable={canDrag}
                  onDragStart={(e: DragEvent) => {
                    e.dataTransfer.setData(ROUTE_DRAG, stop.key);
                    e.dataTransfer.effectAllowed = 'move';
                    setDragKey(stop.key);
                  }}
                  onDragEnd={() => {
                    setDragKey(null);
                    setOverKey(null);
                  }}
                  onDragOver={(e: DragEvent) => {
                    if (!canDrag) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (overKey !== stop.key) setOverKey(stop.key);
                  }}
                  onDragLeave={() => {
                    if (overKey === stop.key) setOverKey(null);
                  }}
                  onDrop={(e: DragEvent) => {
                    e.preventDefault();
                    const fromKey = e.dataTransfer.getData(ROUTE_DRAG) || dragKey;
                    setDragKey(null);
                    setOverKey(null);
                    if (!fromKey) return;
                    applyDrag(fromKey, stop.key);
                  }}
                  className={cn(
                    'group/stop relative rounded-xl transition',
                    canDrag && 'cursor-grab active:cursor-grabbing',
                    dragKey === stop.key && 'opacity-60',
                    overKey === stop.key &&
                      dragKey &&
                      dragKey !== stop.key &&
                      'ring-2 ring-primary/40',
                  )}
                >
                  {canDrag ? (
                    <div
                      className="pointer-events-none absolute left-0.5 top-1/2 z-10 -translate-y-1/2 text-muted-foreground/60 opacity-0 transition-opacity group-hover/stop:opacity-100"
                      aria-hidden
                    >
                      <GripVertical className="size-3.5" />
                    </div>
                  ) : null}
                  {card}
                </div>
              );
            });
            if (visit.length === 1) return cards[0];
            return (
              <section
                key={visit.map((x) => x.key).join('|')}
                className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-2 dark:border-primary/25"
              >
                <p className="flex items-center gap-2 px-1 pt-0.5 text-sm font-medium">
                  <MapPin className="size-4 shrink-0 text-primary" />
                  {t('tasks.driver.routeSameVisit', { count: visit.length })}
                </p>
                {cards}
              </section>
            );
          });

  return (
    <div className="space-y-3">
      {isCurrent ? now : null}
      {isCurrent && !current && !tripStarted && vanCounts.total > 0 ? (
        <InfoCallout tone="info">
          {t(
            heldTasks.length > 0
              ? 'tasks.driver.nowScreen.atWorkshopLoading'
              : 'tasks.driver.nowScreen.atWorkshop',
            { count: vanCounts.total },
          )}
        </InfoCallout>
      ) : null}
      {view === 'next' && headline.finish ? (
        <p className="text-sm text-muted-foreground">{headline.finish}</p>
      ) : null}
      {view === 'plan' && current ? (
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm dark:border-white/15">
          {t('tasks.driver.nowScreen.planNow', {
            number: current.task.orderNumber,
            name: current.task.customer?.fullName ?? '—',
          })}
          <Button asChild variant="outline" size="sm">
            <Link to="/tasks">{t('tasks.driver.nowScreen.goNow')}</Link>
          </Button>
        </p>
      ) : null}
      {view === 'next' && lateItems.length > 0 ? (
        <InfoCallout tone="warning">
          <Link to="/tasks/plan" className="underline">
            {t('tasks.driver.nowScreen.late', { count: lateItems.length })}
          </Link>
        </InfoCallout>
      ) : null}
      {view !== 'plan' ? null : (
      <RoutePlanHeader
        headline={headline}
        facts={dutyActive ? facts : []}
        plan={dutyActive ? plan : undefined}
        lateItems={dutyActive ? lateItems : []}
        busy={busy}
        optimizing={optimize.isPending}
        canOptimize={dutyActive && entries.length >= 2}
        onOptimize={runOptimize}
        optimizedResult={dutyActive ? optimizedResult : null}
        onCloseOptimized={() => setOptimized(null)}
        hideOptimize
        mixed
        allowCalls={dutyActive}
      />
      )}
      {/* Reys qayta tuzilayotganda ro'yxat XIRALASHADI va ustida yozuv —
          haydovchi qotib qolgandek bo'lmasin (tur tablari bilan bir xil). */}
      <div className="relative">
        {busy ? (
          <div className="pointer-events-none absolute inset-x-0 top-6 z-20 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium shadow-md dark:border-white/15">
              <Loader2 className="size-4 animate-spin text-primary" />
              {reorder.isPending ? t('tasks.driver.routeSaving') : t('tasks.driver.routeRebuilding')}
            </span>
          </div>
        ) : null}
      <div
        className={cn(
          'space-y-3 transition-opacity',
          busy && 'pointer-events-none opacity-40',
          isCurrent && workshopFirst && 'rounded-2xl border border-border/80 bg-muted/30 p-3 dark:border-white/10 dark:bg-white/[0.03]',
        )}
        aria-busy={busy}
      >
        {/* Bitta tashrif (bir joydagi ikki ish) — bir ramkada, ustida izoh. */}
        {renderVisits(visible)}
      </div>
      </div>
      {isWork && rest.length > 0 ? (
        <section className="space-y-3 pt-2">
          <div className="space-y-0.5 px-1">
            <p className="text-sm font-semibold">
              {t('tasks.driver.nowScreen.restTitle', { count: rest.filter(isStop).length })}
            </p>
            {headline.finish ? (
              <p className="text-xs text-muted-foreground">{headline.finish}</p>
            ) : null}
          </div>
          {lateItems.length > 0 ? (
            <InfoCallout tone="warning">
              <Link to="/tasks/plan" className="underline">
                {t('tasks.driver.nowScreen.late', { count: lateItems.length })}
              </Link>
            </InfoCallout>
          ) : null}
          <div className={cn('space-y-3', busy && 'pointer-events-none opacity-40')}>
            {renderVisits(rest)}
          </div>
        </section>
      ) : null}
      {view !== 'current' ? looseSection : null}
      {view === 'next' ? (
        <Button asChild variant="outline" className="w-full">
          <Link to="/tasks/plan">{t('tasks.driver.nowScreen.fullPlan')}</Link>
        </Button>
      ) : null}
    </div>
  );
}
