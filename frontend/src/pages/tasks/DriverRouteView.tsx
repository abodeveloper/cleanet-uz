import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, MapPin, Package, Route, Shuffle, Truck } from 'lucide-react';
import { queryKeys } from '@/api';
import { LoadingState } from '@/components/common';
import type { DriverTask } from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import {
  useDriverRoute,
  useOptimizeDriverRoute,
  useReorderDriverRoute,
  useSetDriverRouteMode,
} from '@/modules/orders/hooks/useDriverRoute';
import { useDriverRoutePlan } from '@/modules/orders/hooks/useDriverRoutePlan';
import {
  planMatchesOrder,
  routeFacts,
  routeHeadline,
  routeLateItems,
  routeOptimizeResult,
  type RouteEstimate,
} from '@/modules/orders/utils/driver-route-plan';
import {
  DRIVER_ROUTE_MODES,
  routeStopKey,
  type DriverRouteMode,
} from '@/modules/orders/utils/driver-trip';
import { groupSameVisits } from '@/modules/orders/utils/same-spot';
import { useTranslation } from '@/i18n';
import { formatDateValue } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { DriverStopCompact } from './DriverStopCompact';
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
export function DriverRouteView() {
  const { t, locale } = useTranslation();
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
  const setMode = useSetDriverRouteMode();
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

  const plan = useDriverRoutePlan('mixed', stopKeys, stopKeys.length > 0).data;
  const estimateById = new Map(plan?.stops.map((e) => [e.orderId, { ...e, from: plan.from }]));
  const tasks = stops.map((s) => s.task);
  const headline = routeHeadline(t, stops.length, plan);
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
  const busy = setMode.isPending || reorder.isPending || optimize.isPending;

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

  const move = (index: number, direction: 'up' | 'down') => {
    const to = direction === 'up' ? index - 1 : index + 1;
    if (to < 0 || to >= stopKeys.length) return;
    // Sex to'xtashi orqali o'tib bo'lmaydi: sexdan olinadigan sexdan oldin
    // bo'lolmaydi, qolganini esa server bosqichi bo'yicha qaytaradi.
    if (stopKeys[to] === WORKSHOP_STOP_KEY || stopKeys[index] === WORKSHOP_STOP_KEY) return;
    const next = [...stopKeys];
    [next[index], next[to]] = [next[to], next[index]];
    const prev = keys;
    setKeys(next);
    setOptimized(null);
    reorder.mutate(next, { onError: () => setKeys(prev) });
  };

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
  const mode: DriverRouteMode = route?.mode ?? 'delivery_first';

  const modePicker = (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t('tasks.driver.routeMode.title')}</p>
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 dark:bg-white/5">
        {DRIVER_ROUTE_MODES.map((m) => {
          const Icon = MODE_ICON[m];
          // Bosilgan tartib qayta tuzilayotganda — o'sha tugmada aylanuvchi belgi.
          const loadingThis = setMode.isPending && setMode.variables === m;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              disabled={busy}
              onClick={() => {
                if (m === mode) return;
                setOptimized(null);
                setMode.mutate(m);
              }}
              className={cn(
                'flex items-center justify-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium transition-colors disabled:cursor-default',
                mode === m || loadingThis
                  ? 'bg-card text-foreground shadow-sm dark:bg-white/10'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {loadingThis ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
              ) : (
                <Icon className={cn('size-4 shrink-0', mode === m && 'text-primary')} />
              )}
              <span className="truncate">{t(`tasks.driver.routeMode.${m}`)}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t(`tasks.driver.routeModeHint.${mode}`)}</p>
    </div>
  );

  if (loading) {
    return <LoadingState />;
  }

  if (stops.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center dark:border-white/15">
        <Route className="mx-auto size-6 text-muted-foreground" />
        <p className="mt-2 font-medium">{t('tasks.driver.routeMixedEmpty')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('tasks.driver.routeMixedEmptyHint')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <RoutePlanHeader
        headline={headline}
        facts={facts}
        plan={plan}
        lateItems={lateItems}
        busy={busy}
        optimizing={optimize.isPending || setMode.isPending}
        canOptimize={entries.length >= 2}
        onOptimize={runOptimize}
        optimizedResult={optimizedResult}
        onCloseOptimized={() => setOptimized(null)}
        extra={modePicker}
        mixed
        onSwitchMode={(m) => {
          setOptimized(null);
          setMode.mutate(m);
        }}
      />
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
        className={cn('space-y-3 transition-opacity', busy && 'pointer-events-none opacity-40')}
        aria-busy={busy}
      >
        {/* Bitta tashrif (bir joydagi ikki ish) — bir ramkada, ustida izoh. */}
        {groupSameVisits(entries, (e) =>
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
                  tasks={heldTasks}
                  estimate={estimateById.get(WORKSHOP_STOP_KEY)}
                />
              );
            }
            const stop = entry;
            return (index === 0) === toggled.has(stop.key) ? (
              <DriverStopCompact
                key={stop.key}
                task={stop.task}
                phase={stop.phase}
                routeIndex={index}
                routeTotal={entries.length}
                routeEstimate={estimateById.get(stop.task.id)}
                onExpand={() => toggle(stop.key)}
                showPhase
              />
            ) : (
              <DriverTaskCard
                key={stop.key}
                task={stop.task}
                phase={stop.phase}
                stage={stop.stage}
                routeIndex={index}
                routeTotal={entries.length}
                routeEstimate={estimateById.get(stop.task.id)}
                onCollapse={entries.length > 1 ? () => toggle(stop.key) : undefined}
                onRouteMove={(dir) => move(index, dir)}
                showPhase
              />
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
        })}
      </div>
      </div>
    </div>
  );
}

/** Tartib — ikonka bilan: yuk mashinasi (yetkazish), aralash, quti (olib kelish). */
const MODE_ICON: Record<DriverRouteMode, typeof Truck> = {
  delivery_first: Truck,
  mixed: Shuffle,
  pickup_first: Package,
};
