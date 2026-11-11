import { DriverDutyRow } from '~/features/tasks/DriverDutyRow';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useDriverRoute, useSetDriverVanFull } from '@/modules/orders/hooks/useDriverRoute';
import { useDriverRoutePlan } from '@/modules/orders/hooks/useDriverRoutePlan';
import { formatMoney } from '@/lib/number-format';
import { useDriverTrip } from '@/modules/orders/hooks/useDriverTrip';
import { shouldShowDriverTripBar } from '@/modules/orders/utils/driver-trip';
import {
  driverRemainingStops,
  driverVanCounts,
  legacyDriverTaskHref,
  type DriverNowTab,
} from '@/modules/orders/utils/driver-now';
import { DriverVanSection } from '~/features/tasks/DriverVanSection';
import { DriverFlowBar } from '~/features/tasks/DriverFlowBar';
import { useDriverFlow } from '@/modules/orders/hooks/useDriverFlow';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { AlertTriangle, Banknote, ClipboardList, MapPin, Truck } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { DriverTask, OnSiteTask, QueueItem } from '@/modules/orders';
import { useTasksSummary } from '@/modules/orders';
import { queryKeys } from '~/api';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  Button,
  Callout,
  FilterChips,
  InfiniteList,
  MetricCard,
  MetricGrid,
  SearchField,
  SegmentedControl,
  Text,
  type SegmentOption,
} from '~/components/ui';
import { MyVehicleStrip } from '~/features/vehicles/MyVehicleStrip';
import { TransferRequestsCard } from '~/features/tasks/TransferRequestsCard';
import { DriverTripBar } from '~/features/tasks/DriverTripBar';
import { WorkshopLocationsScreen } from '~/features/orders/WorkshopLocationsScreen';
import { DriverRouteMixedList } from '~/features/tasks/DriverRouteMixedList';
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

/** «Hozir» — web `DriverNowView` bilan bir xil; bosh sahifadan alohida. */
function DriverTasks() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ phase?: string; stage?: string; view?: string; tab?: string }>();
  const router = useRouter();
  const { step } = useDriverFlow();
  // «Keyingi manzillar» faqat yo'lda (web bilan bir xil).
  const showNext = step === 'road';
  const [pickedTab, setTab] = useState<DriverNowTab>(
    params.tab === 'van' || params.stage === 'in_van' || params.stage === 'en_route' ? 'van' : 'current',
  );
  const tab: DriverNowTab = pickedTab === 'next' && !showNext ? 'current' : pickedTab;
  const summary = useTasksSummary().data;
  const route = useDriverRoute().data;
  const setFull = useSetDriverVanFull();
  const order = route?.order ?? [];
  const plan = useDriverRoutePlan('mixed', order, order.length > 0).data;
  const van = driverVanCounts(summary?.driverStages);
  const remaining = driverRemainingStops(order, Boolean(summary?.activeStop));
  const tripData = useDriverTrip().data;
  const dutyActive = isDutyActive(useMyDuty().data);
  const showTripBar = !!tripData && shouldShowDriverTripBar({ dutyActive, hasTrip: !!tripData.trip });
  // Eski tur/bosqich havolalari yangi joyiga.
  const legacy = legacyDriverTaskHref(params.phase ?? null, params.stage ?? null, params.view ?? null);
  if (legacy && !legacy.startsWith('/tasks?')) {
    return <Redirect href={legacy.replace('/tasks/plan', '/plan') as never} />;
  }
  const late = plan?.summary.lateCount ?? 0;
  return (
    <>
      <AppTopBar title={t('tasks.driver.nowScreen.title')} />
      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <MyVehicleStrip header={<DriverDutyRow />}>
          {showTripBar ? <DriverTripBar embedded /> : null}
        </MyVehicleStrip>
        <MetricGrid>
          <MetricCard
            label={t('tasks.driver.nowScreen.tabVan')}
            value={String(van.total)}
            icon={Truck}
            onPress={() => setTab('van')}
          />
          <MetricCard
            label={t('tasks.driver.nowScreen.metricLeft')}
            value={String(remaining)}
            icon={MapPin}
            onPress={() => (showNext ? setTab('next') : router.push('/plan' as never))}
          />
          <MetricCard
            label={t('tasks.driver.nowScreen.metricLate')}
            value={String(late)}
            icon={AlertTriangle}
            tone={late > 0 ? 'destructive' : 'default'}
            onPress={() => (showNext ? setTab('next') : router.push('/plan' as never))}
          />
          <MetricCard
            label={t('tasks.driver.nowScreen.metricCash')}
            value={formatMoney(summary?.pendingCashAmount ?? '0')}
            icon={Banknote}
            onPress={() => router.push('/my-cash')}
          />
        </MetricGrid>
        <DriverFlowBar />
        <TransferRequestsCard />
        {route?.vanFull || route?.skippedLoad ? (
          <View className="gap-2">
            <Callout
              tone="warning"
              title={t(
                route.vanFull ? 'tasks.driver.nowScreen.vanFullBanner' : 'tasks.driver.nowScreen.skipLoadBanner',
                { count: route.leftAtWorkshop ?? 0 },
              )}
            />
            <Button
              label={t('tasks.driver.nowScreen.vanFullUndo')}
              variant="outline"
              size="sm"
              fullWidth
              loading={setFull.isPending}
              onPress={() => setFull.mutate({ full: false })}
            />
          </View>
        ) : null}
        <SegmentedControl<DriverNowTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'current', label: t('tasks.driver.nowScreen.tabCurrent') },
            { value: 'van', label: t('tasks.driver.nowScreen.tabVan'), count: van.total },
            ...(showNext
              ? [{ value: 'next' as const, label: t('tasks.driver.nowScreen.tabNext'), count: remaining }]
              : []),
          ]}
        />
      </View>
      <View className="flex-1 bg-background">
        {tab === 'van' ? (
          <ScrollView contentContainerClassName="px-4 pb-6 pt-2">
            <DriverVanSection />
          </ScrollView>
        ) : (
          <DriverRouteMixedList key={tab} view={tab === 'current' && step === 'route' ? 'plan' : tab === 'next' ? 'next' : 'current'} />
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
