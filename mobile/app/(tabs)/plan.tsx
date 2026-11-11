import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Route } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { queryKeys } from '@/api';
import { useTasksSummary, type DriverTask } from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { useDriverRoute } from '@/modules/orders/hooks/useDriverRoute';
import { WORKSHOP_STOP_KEY } from '@/modules/orders/utils/workshop-stop';
import { DRIVER_PLAN_DAYS, type DriverPlanDay } from '@/modules/orders/utils/driver-now';
import { taskRouteDay } from '@/modules/orders/utils/route-day';
import { AppTopBar } from '~/components/app/AppTopBar';
import { Callout, FilterChips, InfiniteList, SegmentedControl, Text } from '~/components/ui';
import { DriverRouteMixedList } from '~/features/tasks/DriverRouteMixedList';
import { DriverTaskCard } from '~/features/tasks/DriverTaskCard';
import { DriverTasksMap } from '~/features/tasks/DriverTasksMap';
import { useTranslation } from '~/i18n';

type Phase = 'pickup' | 'delivery';
interface Row {
  phase: Phase;
  stage: string;
  task: DriverTask;
}

function useSource(phase: Phase, stage: string) {
  const params = { phase, stage, limit: 100 };
  const q = useQuery({
    queryKey: queryKeys.orders.myTasks(params),
    queryFn: () => ordersApi.getMyDriverTasks(params),
  });
  return { ...q, rows: (q.data?.data ?? []).map((task): Row => ({ phase, stage, task })) };
}

/** «Reja» — web `DriverPlanPage` bilan bir xil: kunlar, navbat va xarita. */
export default function DriverPlanScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ day?: string; view?: string }>();
  const [view, setView] = useState<'list' | 'map'>(params.view === 'map' ? 'map' : 'list');
  const [day, setDay] = useState<DriverPlanDay>(params.day === 'queue' ? 'queue' : 'today');
  const summary = useTasksSummary().data;
  const route = useDriverRoute().data;
  const a = useSource('delivery', 'in_van');
  const b = useSource('delivery', 'assigned');
  const c = useSource('pickup', 'assigned');
  const qp = useSource('pickup', 'pool');
  const qd = useSource('delivery', 'pool');
  const mine = [...a.rows, ...b.rows, ...c.rows];
  const queue = [...qp.rows, ...qd.rows];
  const countOf = (d: DriverPlanDay) =>
    d === 'today'
      ? (route?.order.filter((key) => key !== WORKSHOP_STOP_KEY).length ?? 0)
      : d === 'queue'
        ? queue.length
        : mine.filter((row) => taskRouteDay(row.task, row.phase) === d).length;
  const options = DRIVER_PLAN_DAYS.filter(
    (d) => d === 'today' || d === 'queue' || countOf(d) > 0,
  ).map((d) => ({
    value: d,
    label: d === 'queue' ? t('tasks.driver.nowScreen.queue') : t(`tasks.driver.routeDay.${d}`),
    count: countOf(d),
  }));
  const rows = day === 'queue' ? queue : mine.filter((row) => taskRouteDay(row.task, row.phase) === day);
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpened((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const others = summary?.otherDriversToday ?? 0;

  return (
    <>
      <AppTopBar title={t('tasks.driver.nowScreen.planTitle')} />
      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SegmentedControl<'list' | 'map'>
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: t('tasks.driver.viewList') },
            { value: 'map', label: t('tasks.driver.viewMap') },
          ]}
        />
        {view === 'list' ? (
          <>
            <FilterChips<DriverPlanDay> value={day} onChange={setDay} options={options} />
            {others > 0 ? (
              <Text variant="caption" tone="muted">
                {t('tasks.driver.nowScreen.others', { count: others })}
              </Text>
            ) : null}
          </>
        ) : null}
      </View>
      <View className="flex-1 bg-background">
        {view === 'map' ? (
          <DriverTasksMap />
        ) : day === 'today' ? (
          <DriverRouteMixedList view="plan" />
        ) : (
          <InfiniteList<Row>
            items={rows}
            total={rows.length}
            isLoading={a.isLoading || b.isLoading || c.isLoading || qp.isLoading || qd.isLoading}
            isRefetching={false}
            isFetchingNextPage={false}
            error={null}
            onEndReached={() => undefined}
            onRefresh={() => {
              void a.refetch();
              void b.refetch();
              void c.refetch();
              void qp.refetch();
              void qd.refetch();
            }}
            keyExtractor={(row) => `${row.phase}:${row.task.id}`}
            header={
              day === 'queue' ? undefined : (
                <Callout tone="info" title={t(`tasks.driver.routeDayHint.${day}`)} />
              )
            }
            renderItem={({ task, phase, stage }) => (
              <DriverTaskCard
                task={task}
                phase={phase}
                stage={stage}
                expanded={day === 'queue' || opened.has(task.id)}
                onToggleExpand={
                  day === 'queue' ? undefined : () => toggle(task.id)
                }
                outsideRoute={day !== 'queue'}
                showPhase
              />
            )}
            emptyIcon={Route}
            emptyTitle={t(day === 'queue' ? 'tasks.driver.pickupPoolEmpty' : 'tasks.driver.routeMixedEmpty')}
          />
        )}
      </View>
    </>
  );
}
