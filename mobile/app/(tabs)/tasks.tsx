import { useLocalSearchParams } from 'expo-router';
import { ClipboardList } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { DriverTask, OnSiteTask, QueueItem } from '@/modules/orders';
import { useTasksSummary } from '@/modules/orders';
import { queryKeys } from '~/api';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  FilterChips,
  InfiniteList,
  SearchField,
  SegmentedControl,
  Text,
  type SegmentOption,
} from '~/components/ui';
import { MyVehicleStrip } from '~/features/vehicles/MyVehicleStrip';
import { WorkshopLocationsScreen } from '~/features/orders/WorkshopLocationsScreen';
import { DriverTaskCard } from '~/features/tasks/DriverTaskCard';
import { DriverTasksMap } from '~/features/tasks/DriverTasksMap';
import { OnSiteTaskCard } from '~/features/tasks/OnSiteTaskCard';
import { QueueItemCard } from '~/features/tasks/QueueItemCard';
import { useTranslation } from '~/i18n';
import { useDebouncedValue } from '~/lib/use-debounced-value';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useCurrentRole } from '~/stores/auth-store';

/**
 * «Mening vazifalarim» — maydon xodimining asosiy ekrani.
 *
 * Bosqichlar web'dagi bilan bir xil (`phase` + `stage` parametrlari),
 * lekin mobilda ikki qavatli tab o'rniga: yuqorida segment (bosqich turi),
 * ostida gorizontal chiplar (bosqich). Shunda barmoq bir joyda qoladi.
 */
/**
 * Bosh sahifadagi metrika «aynan shu bosqich»ni ochadi: `/tasks?phase=…&stage=…`
 * — havola yozuvi web bilan bir xil. Parametr bir marta qo'llanadi, keyin
 * xodim chiplarni erkin almashtiradi (aks holda tanlov orqaga sakrardi).
 */
function useRouteStage(
  apply: (route: { phase?: string; stage?: string }) => void,
) {
  const route = useLocalSearchParams<{ phase?: string; stage?: string }>();
  const key = `${route.phase ?? ''}|${route.stage ?? ''}`;
  const applied = useRef('');
  const applyRef = useRef(apply);
  applyRef.current = apply;

  useEffect(() => {
    if (key === '|' || key === applied.current) return;
    applied.current = key;
    applyRef.current({ phase: route.phase, stage: route.stage });
  }, [key, route.phase, route.stage]);
}

export default function TasksScreen() {
  const { t } = useTranslation();
  const role = useCurrentRole();
  const { data: summary } = useTasksSummary();

  if (role === 'driver') return <DriverTasks />;
  if (role === 'on_site_washer') return <OnSiteTasks />;
  // Bo‘lim sahifasi — navbat + joylar.
  if (role === 'washer') {
    return <WorkshopLocationsScreen department="wash" />;
  }
  if (role === 'packager') {
    return <WorkshopLocationsScreen department="pack" />;
  }

  return (
    <QueueTasks
      role="packager"
      title={t('tasks.queue.titlePackager')}
      stages={[
        {
          value: 'queue',
          label: t('tasks.queue.tabPackagingQueue'),
          count: summary?.queueItems,
        },
        {
          value: 'packaging',
          label: t('tasks.queue.tabPackaging'),
          count: summary?.packagingItems,
        },
        {
          value: 'done',
          label: t('tasks.queue.tabDone'),
          count: summary?.doneItems,
        },
      ]}
    />
  );
}

function DriverTasks() {
  const { t } = useTranslation();
  const { data: summary } = useTasksSummary();
  const [phase, setPhase] = useState<'pickup' | 'delivery'>('pickup');
  const [stage, setStage] = useState('pool');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 400);

  useRouteStage((route) => {
    const nextPhase = route.phase === 'delivery' ? 'delivery' : 'pickup';
    setPhase(nextPhase);
    const allowed = [
      'pool',
      'assigned',
      'en_route',
      'in_van',
      nextPhase === 'pickup' ? 'picked_up' : 'delivered',
    ];
    setStage(route.stage && allowed.includes(route.stage) ? route.stage : 'pool');
  });

  const stageCounts =
    phase === 'pickup'
      ? summary?.driverStages?.pickup
      : summary?.driverStages?.delivery;

  const stages: SegmentOption[] = useMemo(() => {
    const doneValue = phase === 'pickup' ? 'picked_up' : 'delivered';
    return [
      {
        value: 'pool',
        label: t(
          phase === 'pickup'
            ? 'tasks.driver.tabs.pickupPool'
            : 'tasks.driver.tabs.deliveryPool',
        ),
        count: stageCounts?.pool,
      },
      {
        value: 'assigned',
        label: t(
          phase === 'pickup'
            ? 'tasks.driver.tabs.pickupAssigned'
            : 'tasks.driver.tabs.deliveryAssigned',
        ),
        count: stageCounts?.assigned,
      },
      /*
       * «Mashinada» ikkala oqimda ham bor, lekin JOYI boshqa: olib
       * kelishda gilam yo'lning OXIRIDA (mijozda) yuklanadi, yetkazishda
       * esa BOSHIDA (sexdan olinadi). Tab tartibi shu ketma-ketlikni
       * takrorlaydi.
       */
      ...(phase === 'delivery'
        ? [
            {
              value: 'in_van',
              label: t('tasks.driver.tabs.deliveryInVan'),
              count: stageCounts?.in_van,
            },
          ]
        : []),
      {
        value: 'en_route',
        label: t(
          phase === 'pickup'
            ? 'tasks.driver.tabs.pickupEnRoute'
            : 'tasks.driver.tabs.deliveryEnRoute',
        ),
        count: stageCounts?.en_route,
      },
      ...(phase === 'pickup'
        ? [
            {
              value: 'in_van',
              label: t('tasks.driver.tabs.pickupInVan'),
              count: stageCounts?.in_van,
            },
          ]
        : []),
      {
        value: doneValue,
        label: t(
          phase === 'pickup'
            ? 'tasks.driver.tabs.pickupPickedUp'
            : 'tasks.driver.tabs.deliveryDone',
        ),
      },
    ];
  }, [phase, stageCounts, t]);

  // Xaritada hammasi ko‘rinsin — sahifa cheklovi bo‘sh joylarni yashirmasın.
  const list = useInfiniteList<DriverTask>(
    queryKeys.orders.myTasks({ phase, stage }),
    '/orders/my-tasks',
    {
      params: { phase, stage, search: debounced || undefined },
      limit: view === 'map' ? 100 : 20,
    },
  );

  // Xarita ochiq bo‘lsa keyingi sahifalarni ham yuklab qo‘yamiz.
  useEffect(() => {
    if (view !== 'map') return;
    if (list.hasNextPage && !list.isFetchingNextPage) {
      list.loadMore();
    }
  }, [
    view,
    list.hasNextPage,
    list.isFetchingNextPage,
    list.items.length,
    list.loadMore,
  ]);

  const hasActiveFilters = Boolean(search.trim());
  const clearFilters = () => setSearch('');

  return (
    <>
      <AppTopBar title={t('tasks.driver.title')} />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <MyVehicleStrip />
        <SegmentedControl
          value={phase}
          onChange={(value) => {
            setPhase(value);
            setStage('pool');
          }}
          options={[
            { value: 'pickup', label: t('tasks.driver.pickupSection') },
            { value: 'delivery', label: t('tasks.driver.deliverySection') },
          ]}
        />
        <SegmentedControl<'list' | 'map'>
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: t('tasks.driver.viewList') },
            { value: 'map', label: t('tasks.driver.viewMap') },
          ]}
        />
        {view === 'list' ? (
          <SearchField
            value={search}
            onChangeText={setSearch}
            placeholder={t('tasks.driver.searchPlaceholder')}
          />
        ) : null}
        <FilterChips value={stage} onChange={setStage} options={stages} />
      </View>

      <View className="flex-1 bg-background">
        {view === 'map' ? (
          <DriverTasksMap tasks={list.items} phase={phase} />
        ) : (
          <InfiniteList<DriverTask>
            items={list.items}
            total={list.total}
            isLoading={list.isLoading}
            isRefetching={list.isRefetching}
            isFetchingNextPage={list.isFetchingNextPage}
            error={list.error}
            onEndReached={list.loadMore}
            onRefresh={() => void list.refetch()}
            keyExtractor={(task) => task.id}
            renderItem={(task, index) => (
              <DriverTaskCard
                task={task}
                phase={phase}
                stage={stage}
                routeIndex={
                  phase === 'delivery' && stage === 'in_van' ? index : undefined
                }
                routeTotal={
                  phase === 'delivery' && stage === 'in_van'
                    ? list.items.length
                    : undefined
                }
              />
            )}
            emptyIcon={ClipboardList}
            emptyTitle={t('tasks.driver.empty')}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={clearFilters}
          />
        )}
      </View>
    </>
  );
}

const ON_SITE_STAGES = ['pool', 'assigned', 'en_route', 'working', 'done'];

function OnSiteTasks() {
  const { t } = useTranslation();
  const { data: summary } = useTasksSummary();
  const [stage, setStage] = useState('pool');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 400);

  useRouteStage((route) => {
    if (route.stage && ON_SITE_STAGES.includes(route.stage)) {
      setStage(route.stage);
    }
  });

  const counts = summary?.onSiteStages;
  const stages: SegmentOption[] = [
    { value: 'pool', label: t('tasks.onSite.stages.pool'), count: counts?.pool },
    {
      value: 'assigned',
      label: t('tasks.onSite.stages.assigned'),
      count: counts?.assigned,
    },
    {
      value: 'en_route',
      label: t('tasks.onSite.stages.en_route'),
      count: counts?.en_route,
    },
    {
      value: 'working',
      label: t('tasks.onSite.stages.working'),
      count: counts?.working,
    },
    { value: 'done', label: t('tasks.onSite.stages.done'), count: counts?.done },
  ];

  const list = useInfiniteList<OnSiteTask>(
    queryKeys.orders.myTasks({ phase: 'on_site', stage }),
    '/orders/my-tasks',
    { params: { phase: 'on_site', stage, search: debounced || undefined } },
  );

  const hasActiveFilters = Boolean(search.trim());
  const clearFilters = () => setSearch('');

  return (
    <>
      <AppTopBar title={t('tasks.onSite.title')} />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={t('tasks.onSite.searchPlaceholder')}
        />
        <FilterChips value={stage} onChange={setStage} options={stages} />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<OnSiteTask>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(task) => task.id}
          renderItem={(task) => <OnSiteTaskCard task={task} stage={stage} />}
          emptyIcon={ClipboardList}
          emptyTitle={t(`tasks.onSite.empty.${stage}`)}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
        />
      </View>
    </>
  );
}

function QueueTasks({
  role,
  title,
  stages,
}: {
  role: 'washer' | 'packager';
  title: string;
  stages: SegmentOption[];
}) {
  const { t } = useTranslation();
  const [stage, setStage] = useState(stages[0]?.value ?? 'queued');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 400);

  useRouteStage((route) => {
    if (route.stage && stages.some((option) => option.value === route.stage)) {
      setStage(route.stage);
    }
  });

  const list = useInfiniteList<QueueItem>(
    queryKeys.orders.workQueue({ stage }),
    '/orders/items/queue',
    { params: { stage, search: debounced || undefined } },
  );

  const hasActiveFilters = Boolean(search.trim());
  const clearFilters = () => setSearch('');
  const splitActive = stage === 'washing' || stage === 'packaging';

  return (
    <>
      <AppTopBar title={title} />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={t('tasks.queue.searchPlaceholder')}
        />
        <SegmentedControl value={stage} onChange={setStage} options={stages} />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<QueueItem>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(item) => item.id}
          renderItem={(item, index) => {
            const isMine =
              role === 'washer' ? Boolean(item.isMyWash) : Boolean(item.isMyPackaging);
            const prev = index > 0 ? list.items[index - 1] : null;
            const prevMine = prev
              ? role === 'washer'
                ? Boolean(prev.isMyWash)
                : Boolean(prev.isMyPackaging)
              : null;
            const showMyHeader =
              splitActive && isMine && (index === 0 || prevMine === false);
            const showJoinHeader =
              splitActive && !isMine && (index === 0 || prevMine === true);

            return (
              <View className="gap-2">
                {showMyHeader ? (
                  <Text variant="caption" className="px-1 font-semibold">
                    {t('tasks.queue.sectionMyActive')}
                  </Text>
                ) : null}
                {showJoinHeader ? (
                  <View className="gap-0.5 px-1">
                    <Text variant="caption" className="font-semibold">
                      {t('tasks.queue.sectionJoinable')}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {t('tasks.queue.sectionJoinableHint')}
                    </Text>
                  </View>
                ) : null}
                <QueueItemCard
                  item={item}
                  role={role}
                  stage={
                    stage as 'queued' | 'washing' | 'queue' | 'packaging' | 'done'
                  }
                />
              </View>
            );
          }}
          emptyIcon={ClipboardList}
          emptyTitle={t('tasks.queue.empty')}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
        />
      </View>
    </>
  );
}
