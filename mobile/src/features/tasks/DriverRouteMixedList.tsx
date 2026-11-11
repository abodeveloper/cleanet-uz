import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Package, Route, Shuffle, Truck } from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { queryKeys } from '@/api';
import { useTasksSummary, type DriverTask } from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import {
  useDriverRoute,
  useOptimizeDriverRoute,
  useReorderDriverRoute,
  useSetDriverRouteMode,
} from '@/modules/orders/hooks/useDriverRoute';
import { useDriverRoutePlan } from '@/modules/orders/hooks/useDriverRoutePlan';
import { useDriverTrip } from '@/modules/orders/hooks/useDriverTrip';
import { useActiveDriverStop } from '@/modules/orders/hooks/useActiveDriverStop';
import {
  driverVanCounts,
  driverWorkshopLoadVisible,
  isDriverDayDone,
} from '@/modules/orders/utils/driver-now';
import { groupSameVisits } from '@/modules/orders/utils/same-spot';
import {
  DRIVER_ROUTE_MODES,
  routeStopKey,
  type DriverRouteMode,
} from '@/modules/orders/utils/driver-trip';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { Button, Callout, InfiniteList, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { DriverRouteOptimizeBar } from './DriverRouteOptimizeBar';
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
export function DriverRouteMixedList({ view }: { view: 'current' | 'next' | 'plan' }) {
  const isCurrent = view === 'current';
  const onNow = view !== 'plan';
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const dutyActive = isDutyActive(useMyDuty().data);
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
  const active = useActiveDriverStop();
  const current = isCurrent ? active : null;
  const tripData = useDriverTrip().data;
  const tripStarted = Boolean(tripData?.trip);
  const returning = tripData?.mode === 'returning';
  const summary = useTasksSummary().data;
  const vanCounts = driverVanCounts(summary?.driverStages);
  const vanPickups = summary?.driverStages?.pickup?.in_van ?? 0;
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
  // Yuklash: sex sarlavhasi + olinadiganlarning oddiy kartalari (web bilan bir xil).
  const workshopFirst = !active && entries[0]?.key === WORKSHOP_STOP_KEY;
  const inLoadPhase = isCurrent && workshopFirst;
  const loadVisible = workshopFirst
    ? driverWorkshopLoadVisible(entries, {
        isWorkshop: (e) => e.key === WORKSHOP_STOP_KEY,
        isPendingLoad: (e) => isStop(e) && e.phase === 'delivery' && e.stage === 'assigned',
      })
    : null;
  const loadKeys = loadVisible ? new Set(loadVisible.map((e) => e.key)) : null;
  // Sexga qaytayotganda hozirgi ish — topshirish, keyingi mijoz emas.
  const handingOver = isCurrent && !active && returning && vanPickups > 0;
  const visible = handingOver
    ? []
    : isCurrent
      ? active
        ? []
        : (loadVisible ?? entries.slice(0, 1))
      : view === 'next'
        ? loadKeys
          ? entries.filter((e) => !loadKeys.has(e.key))
          : entries.slice(1)
        : entries;
  const visits = groupSameVisits(visible, (e) =>
    isStop(e)
      ? { lat: e.task.customer?.locationLat ?? null, lng: e.task.customer?.locationLng ?? null }
      : null,
  );
  const phaseById = new Map(stops.map((s) => [s.task.id, s.phase]));
  const plan = useDriverRoutePlan('mixed', stopKeys, stopKeys.length > 0).data;
  const dayDone = isDriverDayDone({
    dutyActive,
    hasActive: Boolean(active),
    routeCount: entries.length,
    vanCount: vanCounts.total,
  });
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
      footer={
        view === 'next' ? (
          <Button
            label={t('tasks.driver.nowScreen.fullPlan')}
            variant="outline"
            fullWidth
            onPress={() => router.push('/plan' as never)}
          />
        ) : undefined
      }
      header={
        current || entries.length > 0 || handingOver || (isCurrent && dayDone) ? (
          <View>
          {/* «Hozir» — yo'lda / mijoz oldidagi buyurtma (web bilan bir xil). */}
          {current ? (
            <View className="mb-3 gap-2">
              <View className="flex-row items-center gap-2">
                <View className="size-2 rounded-full bg-primary" />
                <Text variant="bodyStrong">{t('tasks.driver.routeNow.title')}</Text>
                <Text variant="caption" tone="muted" className="flex-1">
                  {t(entries.length > 0 ? 'tasks.driver.routeNow.hint' : 'tasks.driver.routeNow.last')}
                </Text>
              </View>
              <DriverTaskCard task={current.task} phase={current.phase} stage="en_route" showPhase />
              {entries.length > 0 ? (
                <Text variant="bodyStrong" className="pt-2">
                  {t('tasks.driver.routeNow.next')}
                </Text>
              ) : null}
            </View>
          ) : null}
          {handingOver ? (
            <View className="mb-3">
              <WorkshopStopCard index={0} tasks={[]} handover={vanPickups} canHandOver />
            </View>
          ) : null}
          {isCurrent && dayDone ? (
            <View className="mb-3 gap-2 rounded-2xl border border-border bg-card p-3">
              <Text variant="bodyStrong">{t('tasks.driver.nowScreen.doneTitle')}</Text>
              <Text variant="caption" tone="muted">
                {t('tasks.driver.nowScreen.doneHint')}
              </Text>
              <Button
                label={t('tasks.driver.nowScreen.cash')}
                variant="outline"
                size="sm"
                fullWidth
                onPress={() => router.push('/my-cash')}
              />
            </View>
          ) : null}
          {isCurrent && !active && !tripStarted && vanCounts.total > 0 ? (
            <View className="mb-3">
              <Callout tone="info" title={t('tasks.driver.nowScreen.atWorkshop', { count: vanCounts.total })} />
            </View>
          ) : null}
          {view === 'next' && plan && entries.length > 0 && plan.summary.lateCount ? (
            <View className="mb-3">
              <Callout tone="warning" title={t('tasks.driver.nowScreen.late', { count: plan.summary.lateCount })} />
            </View>
          ) : null}
          {!onNow && active ? (
            <View className="mb-3 gap-2 rounded-2xl border border-border bg-card p-3">
              <Text variant="body">
                {t('tasks.driver.nowScreen.planNow', {
                  number: active.task.orderNumber,
                  name: active.task.customer?.fullName ?? '—',
                })}
              </Text>
              <Button
                label={t('tasks.driver.nowScreen.goNow')}
                variant="outline"
                size="sm"
                fullWidth
                onPress={() => router.push('/tasks')}
              />
            </View>
          ) : null}
          {onNow ? null : entries.length > 0 ? (
            dutyActive ? (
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
                  orderIds: entries.map((e) =>
                    isStop(e) ? e.task.id : WORKSHOP_STOP_KEY,
                  ),
                  switchMode: (m) => {
                    if (!busy) setMode.mutate(m);
                  },
                }}
              />
            ) : (
              <Text variant="bodyStrong" className="mb-2">
                {t('tasks.driver.routeTitlePlan', { count: stops.length })}
              </Text>
            )
          ) : null}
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
                hideStopNumber={inLoadPhase}
                tasks={heldTasks}
                handover={vanPickups}
                canHandOver={isCurrent && index === 0 && !active}
                canMarkFull={
                  isCurrent && !active && heldTasks.length > 0 && vanCounts.total > 0
                }
                canSkip={isCurrent && !active && heldTasks.length > 0}
                estimate={ws ? { ...ws, from: plan?.from ?? null } : undefined}
              />
            );
          }
          const stop = entry;
          const found = plan?.stops.find((e) => e.orderId === stop.task.id);
          const estimate = found ? { ...found, from: plan?.from ?? null } : undefined;
          // «Hozir» da birinchi manzil ochiq; «Reja» — faqat bosilgani.
          const openByDefault = isCurrent && !active;
          return (
            <DriverTaskCard
              key={stop.key}
              task={stop.task}
              phase={stop.phase}
              stage={stop.stage}
              routeIndex={inLoadPhase ? undefined : index}
              routeTotal={inLoadPhase ? undefined : entries.length}
              routeEstimate={inLoadPhase ? undefined : estimate}
              expanded={openByDefault !== toggled.has(stop.key)}
              onToggleExpand={
                entries.length > 1 ? () => toggle(stop.key) : undefined
              }
              onRouteMove={
                inLoadPhase ? undefined : (dir) => move(index, dir)
              }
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
      emptyTitle={t(view === 'next' ? 'tasks.driver.nowScreen.noNext' : 'tasks.driver.routeMixedEmpty')}
      emptyDescription={view === 'next' ? undefined : t('tasks.driver.routeMixedEmptyHint')}
    />
  );
}

/** Tartib — ikonka bilan (web bilan bir xil). */
const MODE_ICON: Record<DriverRouteMode, typeof Truck> = {
  delivery_first: Truck,
  mixed: Shuffle,
  pickup_first: Package,
};
