import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Package, Route, Shuffle, Truck } from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { queryKeys } from '@/api';
import type { DriverTask } from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import {
  useDriverRoute,
  useOptimizeDriverRoute,
  useReorderDriverRoute,
  useSetDriverRouteMode,
} from '@/modules/orders/hooks/useDriverRoute';
import { useDriverRoutePlan } from '@/modules/orders/hooks/useDriverRoutePlan';
import { groupSameVisits } from '@/modules/orders/utils/same-spot';
import {
  DRIVER_ROUTE_MODES,
  routeStopKey,
  type DriverRouteMode,
} from '@/modules/orders/utils/driver-trip';
import { InfiniteList, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { DriverRouteOptimizeBar } from './DriverRouteOptimizeBar';
import { DriverStopCompact } from './DriverStopCompact';
import { DriverTaskCard } from './DriverTaskCard';
import { WorkshopStopCard } from './WorkshopStopCard';
import { WORKSHOP_STOP_KEY } from '@/modules/orders/utils/workshop-stop';

type Phase = 'pickup' | 'delivery';
interface Stop {
  key: string;
  phase: Phase;
  task: DriverTask;
  /** Kartadagi amallar shu bosqichdagidek («Menda» — sexdan qabul). */
  stage: string;
}
/** Reys qatori — buyurtma yoki SEX to'xtashi (web bilan bir xil). */
type Entry = Stop | { key: typeof WORKSHOP_STOP_KEY; workshop: true };
const isStop = (e: Entry): e is Stop => !('workshop' in e);

const PICKUP_PARAMS = { phase: 'pickup', stage: 'assigned', limit: 100 };
const DELIVERY_PARAMS = { phase: 'delivery', stage: 'in_van', limit: 100 };
/** Bugun yetkaziladi, gilam hali SEXDA («Menda») — sex to'xtashidan keyin. */
const HELD_PARAMS = { phase: 'delivery', stage: 'assigned', limit: 100 };

/**
 * «Bugungi reys» — web `DriverRouteView` bilan bir xil: olib kelish va
 * yetkazish bitta ro'yxatda, tartibni haydovchi tanlaydi (navbat serverda
 * qayta quriladi), boshqa mijozga yo'l olsa qolganlari o'sha joydan qayta
 * tartiblanadi (qo'lda surilgan navbatga tegilmaydi).
 */
export function DriverRouteMixedList() {
  const { t } = useTranslation();
  const colors = useThemeColors();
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
  const heldTasks = stops
    .filter((s) => s.stage === 'assigned' && s.phase === 'delivery')
    .map((s) => s.task);
  const stopKeys = entries.map((e) => e.key);
  const visits = groupSameVisits(entries, (e) =>
    isStop(e)
      ? { lat: e.task.customer?.locationLat ?? null, lng: e.task.customer?.locationLng ?? null }
      : null,
  );
  const phaseById = new Map(stops.map((s) => [s.task.id, s.phase]));
  const plan = useDriverRoutePlan('mixed', stopKeys, stopKeys.length > 0).data;
  const busy = setMode.isPending || reorder.isPending || optimize.isPending;


  const move = (index: number, direction: 'up' | 'down') => {
    const to = direction === 'up' ? index - 1 : index + 1;
    if (to < 0 || to >= stopKeys.length) return;
    // Sex to'xtashi orqali o'tib bo'lmaydi (web bilan bir xil).
    if (stopKeys[to] === WORKSHOP_STOP_KEY || stopKeys[index] === WORKSHOP_STOP_KEY) return;
    const next = [...stopKeys];
    [next[index], next[to]] = [next[to], next[index]];
    const prev = keys;
    setKeys(next);
    reorder.mutate(next, { onError: () => setKeys(prev) });
  };

  const [toggled, setToggled] = useState<Set<string>>(() => new Set());
  const toggle = (key: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const mode: DriverRouteMode = route?.mode ?? 'delivery_first';
  const modePicker = (
    <View className="gap-2">
      <Text variant="bodyStrong">{t('tasks.driver.routeMode.title')}</Text>
      {/* Ikonkali kataklar — web tugmalari bilan bir xil ma'no; bosilgani
          qayta tuzilguncha aylanuvchi belgi. */}
      <View className="flex-row gap-2">
        {DRIVER_ROUTE_MODES.map((m) => {
          const Icon = MODE_ICON[m];
          const active = mode === m;
          const loadingThis = setMode.isPending && setMode.variables === m;
          return (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityState={{ selected: active, busy: loadingThis }}
              disabled={busy}
              onPress={() => {
                if (!active) setMode.mutate(m);
              }}
              className={
                active || loadingThis
                  ? 'flex-1 items-center gap-1.5 rounded-xl border-2 border-primary bg-primary/5 px-1 py-2.5'
                  : 'flex-1 items-center gap-1.5 rounded-xl border border-border px-1 py-2.5'
              }
            >
              {loadingThis ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Icon size={18} color={active ? colors.primary : colors.mutedForeground} />
              )}
              <Text
                variant="caption"
                tone={active ? undefined : 'muted'}
                className="text-center font-medium"
                numberOfLines={2}
              >
                {t(`tasks.driver.routeMode.${m}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" tone="muted">
        {t(`tasks.driver.routeModeHint.${mode}`)}
      </Text>
    </View>
  );

  const loading =
    routeQuery.isLoading || pickups.isLoading || deliveries.isLoading || held.isLoading;
  // Reys qayta tuzilayotganda — header ostida yozuv, kartalar xiralashadi.
  const busyBanner = busy ? (
    <View className="mb-3 flex-row items-center justify-center gap-2 rounded-full border border-border bg-card px-4 py-2">
      <ActivityIndicator size="small" color={colors.primary} />
      <Text variant="caption" className="font-medium">
        {reorder.isPending ? t('tasks.driver.routeSaving') : t('tasks.driver.routeRebuilding')}
      </Text>
    </View>
  ) : null;

  return (
    <InfiniteList<Entry[]>
      items={visits}
      total={entries.length}
      isLoading={loading}
      isRefetching={routeQuery.isRefetching}
      isFetchingNextPage={false}
      error={routeQuery.error ?? pickups.error ?? deliveries.error}
      onEndReached={() => undefined}
      onRefresh={() => {
        void routeQuery.refetch();
        void pickups.refetch();
        void deliveries.refetch();
      }}
      keyExtractor={(visit) => visit.map((x) => x.key).join('|')}
      header={
        entries.length > 0 ? (
          <View>
          <DriverRouteOptimizeBar
            phase="pickup"
            tasks={stops.map((s) => s.task)}
            plan={plan}
            mixed={{
              phaseOf: (task) => phaseById.get(task.id) ?? 'pickup',
              manual: Boolean(route?.manual),
              pending: optimize.isPending || setMode.isPending,
              run: (done) =>
                optimize.mutate(undefined, {
                  onSuccess: (res) => {
                    const next = (res as { order?: string[] } | undefined)?.order;
                    if (next?.length) {
                      setKeys(next);
                      done(
                        next
                          .map((k) => (k === WORKSHOP_STOP_KEY ? k : k.split(':')[1]))
                          .join(','),
                      );
                    }
                  },
                }),
              extra: modePicker,
              orderIds: entries.map((e) => (isStop(e) ? e.task.id : WORKSHOP_STOP_KEY)),
              switchMode: (m) => {
                if (!busy) setMode.mutate(m);
              },
            }}
          />
          {busyBanner}
          </View>
        ) : undefined
      }
      renderItem={(visit) => {
        const cards = visit.map((entry) => {
          const index = entries.indexOf(entry);
          if (!isStop(entry)) {
            const ws = plan?.stops.find((e) => e.orderId === WORKSHOP_STOP_KEY);
            return (
              <WorkshopStopCard
                key={entry.key}
                index={index}
                tasks={heldTasks}
                estimate={ws ? { ...ws, from: plan?.from ?? null } : undefined}
              />
            );
          }
          const stop = entry;
          const found = plan?.stops.find((e) => e.orderId === stop.task.id);
          const estimate = found ? { ...found, from: plan?.from ?? null } : undefined;
          return (index === 0) === toggled.has(stop.key) ? (
            <DriverStopCompact
              key={stop.key}
              task={stop.task}
              phase={stop.phase}
              routeIndex={index}
              routeTotal={entries.length}
              routeEstimate={estimate}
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
              routeEstimate={estimate}
              onCollapse={entries.length > 1 ? () => toggle(stop.key) : undefined}
              onRouteMove={(dir) => move(index, dir)}
              showPhase
            />
          );
        });
        return (
          <View style={{ opacity: busy ? 0.4 : 1 }} pointerEvents={busy ? 'none' : 'auto'}>
            {visit.length === 1 ? (
              cards[0]
            ) : (
              // Bitta tashrif (bir joydagi ikki ish) — bir ramkada (web bilan bir xil).
              <View className="gap-2 rounded-2xl border border-primary/30 bg-primary/5 p-2">
                <View className="flex-row items-center gap-2 px-1 pt-0.5">
                  <MapPin size={16} color={colors.primary} />
                  <Text variant="bodyStrong">
                    {t('tasks.driver.routeSameVisit', { count: visit.length })}
                  </Text>
                </View>
                {cards}
              </View>
            )}
          </View>
        );
      }}
      emptyIcon={Route}
      emptyTitle={t('tasks.driver.routeMixedEmpty')}
      emptyDescription={t('tasks.driver.routeMixedEmptyHint')}
    />
  );
}

/** Tartib — ikonka bilan (web bilan bir xil). */
const MODE_ICON: Record<DriverRouteMode, typeof Truck> = {
  delivery_first: Truck,
  mixed: Shuffle,
  pickup_first: Package,
};
