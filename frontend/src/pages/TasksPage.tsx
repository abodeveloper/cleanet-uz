import {
  CheckCircle2,
  ClipboardList,
  ListOrdered,
  Loader2,
  Package,
  Truck,
} from 'lucide-react';
import type { QueueItem } from '@/modules/orders';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  DateRangeFilter
} from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { useUrlTabs, useDriverTaskTabs } from '@/hooks/useUrlTabs';
import { useAuthStore } from '@/stores/auth-store';
import { queryKeys } from '@/api';
import { Navigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/i18n';
import { useTasksSummary, type DriverTaskStagesSummary } from '@/modules/orders';
import {
  taskMainTabsList,
  taskMainTabsShell,
  taskMainTabsTrigger,
  taskMainTabsCountBadge,
  taskSubTabsList,
  taskSubTabsPanel,
} from './tasks/TaskTabStyles';
import { TaskSubTabTrigger } from './tasks/TaskSubTabTrigger';
import { DriverTasksList } from './tasks/DriverTasksList';
import { OnSiteTasksList } from './tasks/OnSiteTasksList';
import {
  QueueItemCard,
} from './tasks/TaskCards';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';
import type { StatusGlossaryVariant } from '@/components/orders/StatusGlossaryDialog';

const WASHER_TABS = ['queued', 'washing', 'done'] as const;
const PACKAGER_TABS = ['queue', 'packaging', 'done'] as const;
const ON_SITE_TABS = ['pool', 'assigned', 'en_route', 'working', 'done'] as const;

function TasksPageHeader({
  title,
  description,
  glossaryVariant}: {
  title: string;
  description: string;
  glossaryVariant: StatusGlossaryVariant;
}) {
  return (
    <PageHeader
      title={title}
      description={description}
      icon={ClipboardList}
      action={<StatusGlossaryDialog variant={glossaryVariant} />}
    />
  );
}

function DriverTasksView() {
  const { t } = useTranslation();
  const { data: tasksSummary } = useTasksSummary();
  const stageCounts = tasksSummary?.driverStages;
  const { phase, stage, setPhase, setStage } = useDriverTaskTabs();

  const pickupStages = [
    { value: 'pool', label: t('tasks.driver.tabs.pickupPool'), empty: t('tasks.driver.pickupPoolEmpty') },
    { value: 'assigned', label: t('tasks.driver.tabs.pickupAssigned'), empty: t('tasks.driver.pickupAssignedEmpty') },
    { value: 'en_route', label: t('tasks.driver.tabs.pickupEnRoute'), empty: t('tasks.driver.pickupEnRouteEmpty') },
    { value: 'in_van', label: t('tasks.driver.tabs.pickupInVan'), empty: t('tasks.driver.pickupInVanEmpty') },
    { value: 'picked_up', label: t('tasks.driver.tabs.pickupPickedUp'), empty: t('tasks.driver.pickedUpEmpty') },
  ];

  const deliveryStages = [
    { value: 'pool', label: t('tasks.driver.tabs.deliveryPool'), empty: t('tasks.driver.deliveryPoolEmpty') },
    { value: 'assigned', label: t('tasks.driver.tabs.deliveryAssigned'), empty: t('tasks.driver.deliveryAssignedEmpty') },
    { value: 'in_van', label: t('tasks.driver.tabs.deliveryInVan'), empty: t('tasks.driver.deliveryInVanEmpty') },
    { value: 'en_route', label: t('tasks.driver.tabs.deliveryEnRoute'), empty: t('tasks.driver.deliveryEnRouteEmpty') },
    { value: 'delivered', label: t('tasks.driver.tabs.deliveryDone'), empty: t('tasks.driver.deliveryDoneEmpty') },
  ];

  const getPickupStageCount = (value: string) =>
    stageCounts?.pickup?.[value as keyof DriverTaskStagesSummary['pickup']];

  const getDeliveryStageCount = (value: string) =>
    stageCounts?.delivery?.[value as keyof DriverTaskStagesSummary['delivery']];

  const mainPhases = [
    { value: 'pickup' as const, icon: Package, label: t('tasks.driver.pickupSection') },
    { value: 'delivery' as const, icon: Truck, label: t('tasks.driver.deliverySection') },
  ];

  return (
    <div className="space-y-6">
      <TasksPageHeader
        title={t('tasks.driver.title')}
        description={t('tasks.driver.descriptionV3')}
        glossaryVariant="driver"
      />
      <Tabs value={phase} onValueChange={(v) => setPhase(v as typeof phase)}>
        <div className={taskMainTabsShell}>
          <TabsList className={taskMainTabsList}>
            {mainPhases.map(({ value, icon: Icon, label }) => (
              <TabsTrigger key={value} value={value} className={taskMainTabsTrigger}>
                <Icon className="size-4" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="pickup" className="mt-5 space-y-5">
          <Tabs
            value={stage}
            onValueChange={(v) => setStage(v as typeof stage)}
            activationMode="manual"
          >
            <TabsList className={taskSubTabsList}>
              {pickupStages.map(({ value, label }) => (
                <TaskSubTabTrigger
                  key={value}
                  value={value}
                  label={label}
                  count={getPickupStageCount(value)}
                />
              ))}
            </TabsList>
            {pickupStages.map(({ value, empty }) => (
              <TabsContent key={value} value={value} forceMount className={taskSubTabsPanel}>
                <DriverTasksList phase="pickup" stage={value} empty={empty} />
              </TabsContent>
            ))}
          </Tabs>
        </TabsContent>

        <TabsContent value="delivery" className="mt-5 space-y-5">
          <Tabs
            value={stage}
            onValueChange={(v) => setStage(v as typeof stage)}
            activationMode="manual"
          >
            <TabsList className={taskSubTabsList}>
              {deliveryStages.map(({ value, label }) => (
                <TaskSubTabTrigger
                  key={value}
                  value={value}
                  label={label}
                  count={getDeliveryStageCount(value)}
                />
              ))}
            </TabsList>
            {deliveryStages.map(({ value, empty }) => (
              <TabsContent key={value} value={value} forceMount className={taskSubTabsPanel}>
                <DriverTasksList phase="delivery" stage={value} empty={empty} />
              </TabsContent>
            ))}
          </Tabs>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function TaskStagePanel({
  stage,
  empty,
  withDateFilter}: {
  stage: string;
  empty: string;
  withDateFilter: boolean;
}) {
  const { t } = useTranslation();
  const filters = useListFilters(
    { period: '', dateFrom: '', dateTo: '' },
    300,
    undefined,
    { persistSearchInUrl: true, keyPrefix: `${stage}_` },
  );
  const dateRangeValue = {
    period: filters.filters.period,
    dateFrom: filters.filters.dateFrom,
    dateTo: filters.filters.dateTo};

  const splitActive = stage === 'washing' || stage === 'packaging';

  return (
    <div className="space-y-4">
      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t('tasks.queue.searchPlaceholder')}
        dateFilter={
          withDateFilter ? (
            <DateRangeFilter value={dateRangeValue} onChange={filters.setFilters} label={t('common.dateFilter.byDone')} />
          ) : undefined
        }
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />
      <PaginatedListView<QueueItem>
        bare
        queryKey={queryKeys.orders.workQueue({ ...filters.params, stage })}
        url="/orders/items/queue"
        params={{ ...filters.params, stage }}
        emptyTitle={empty}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(items) => {
          if (!splitActive) {
            return (
              <div className="space-y-4">
                {items.map((item) => (
                  <QueueItemCard key={item.id} item={item} />
                ))}
              </div>
            );
          }

          const isMine = (item: QueueItem) =>
            stage === 'washing' ? Boolean(item.isMyWash) : Boolean(item.isMyPackaging);
          const mine = items.filter(isMine);
          const joinable = items.filter((item) => !isMine(item));

          return (
            <div className="space-y-6">
              {mine.length > 0 ? (
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    {t('tasks.queue.sectionMyActive')}
                    <span className="ml-2 text-muted-foreground tabular-nums">
                      ({mine.length})
                    </span>
                  </h2>
                  <div className="space-y-4">
                    {mine.map((item) => (
                      <QueueItemCard key={item.id} item={item} />
                    ))}
                  </div>
                </section>
              ) : null}
              {joinable.length > 0 ? (
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    {t('tasks.queue.sectionJoinable')}
                    <span className="ml-2 text-muted-foreground tabular-nums">
                      ({joinable.length})
                    </span>
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t('tasks.queue.sectionJoinableHint')}
                  </p>
                  <div className="space-y-4">
                    {joinable.map((item) => (
                      <QueueItemCard key={item.id} item={item} />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          );
        }}
      </PaginatedListView>
    </div>
  );
}

function WasherTasksView() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs('tab', WASHER_TABS, 'queued');
  const { data: tasksSummary } = useTasksSummary();

  const stages = [
    { value: 'queued' as const, icon: ListOrdered, label: t('tasks.queue.tabQueued'), empty: t('tasks.queue.emptyQueued'), count: tasksSummary?.queuedItems },
    { value: 'washing' as const, icon: Loader2, label: t('tasks.queue.tabWashing'), empty: t('tasks.queue.emptyWashing'), count: tasksSummary?.washingItems },
    { value: 'done' as const, icon: CheckCircle2, label: t('tasks.queue.tabDone'), empty: t('tasks.queue.emptyDone'), count: tasksSummary?.doneItems },
  ];

  return (
    <div className="space-y-6">
      <TasksPageHeader
        title={t('tasks.queue.titleWasher')}
        description={t('tasks.queue.descriptionWasher')}
        glossaryVariant="washer"
      />
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <div className={taskMainTabsShell}>
          <TabsList className={taskMainTabsList}>
            {stages.map(({ value, icon: Icon, label, count }) => (
              <TabsTrigger key={value} value={value} className={taskMainTabsTrigger}>
                <Icon className="size-4" />
                {label}
                {typeof count === 'number' && (
                  <span className={taskMainTabsCountBadge}>{count}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {stages.map(({ value, empty }) => (
          <TabsContent key={value} value={value} className="mt-5 space-y-4">
            <TaskStagePanel
              stage={value}
              empty={empty}
              withDateFilter={value !== 'washing'}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function OnSiteTasksView() {
  const { t } = useTranslation();
  const [stage, setStage] = useUrlTabs('stage', ON_SITE_TABS, 'pool');
  const { data: tasksSummary } = useTasksSummary();
  const stages = ON_SITE_TABS.map((value) => ({
    value,
    label: t(`tasks.onSite.stages.${value}`),
    empty: t(`tasks.onSite.empty.${value}`),
    count: tasksSummary?.onSiteStages?.[value]}));

  return (
    <div className="space-y-6">
      <TasksPageHeader
        title={t('tasks.onSite.title')}
        description={t('tasks.onSite.description')}
        glossaryVariant="on_site"
      />
      <Tabs value={stage} onValueChange={(v) => setStage(v as typeof stage)}>
        <div className={taskMainTabsShell}>
          <TabsList className={taskMainTabsList}>
            {stages.map(({ value, label, count }) => (
              <TabsTrigger key={value} value={value} className={taskMainTabsTrigger}>
                {label}
                {typeof count === 'number' && (
                  <span className={taskMainTabsCountBadge}>{count}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {stages.map(({ value, empty }) => (
          <TabsContent key={value} value={value} className="mt-5 space-y-4">
            <OnSiteTasksList stage={value} empty={empty} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function PackagerTasksView() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs('tab', PACKAGER_TABS, 'queue');
  const { data: tasksSummary } = useTasksSummary();

  const stages = [
    {
      value: 'queue' as const,
      icon: Package,
      label: t('tasks.queue.tabPackagingQueue'),
      empty: t('tasks.queue.emptyPackagingQueue'),
      count: tasksSummary?.queueItems},
    {
      value: 'packaging' as const,
      icon: Loader2,
      label: t('tasks.queue.tabPackaging'),
      empty: t('tasks.queue.emptyPackaging'),
      count: tasksSummary?.packagingItems},
    {
      value: 'done' as const,
      icon: CheckCircle2,
      label: t('tasks.queue.tabDone'),
      empty: t('tasks.queue.emptyDone'),
      count: tasksSummary?.doneItems},
  ];

  return (
    <div className="space-y-6">
      <TasksPageHeader
        title={t('tasks.queue.titlePackager')}
        description={t('tasks.queue.descriptionPackager')}
        glossaryVariant="packager"
      />
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <div className={taskMainTabsShell}>
          <TabsList className={taskMainTabsList}>
            {stages.map(({ value, icon: Icon, label, count }) => (
              <TabsTrigger key={value} value={value} className={taskMainTabsTrigger}>
                <Icon className="size-4" />
                {label}
                {typeof count === 'number' && (
                  <span className={taskMainTabsCountBadge}>{count}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {stages.map(({ value, empty }) => (
          <TabsContent key={value} value={value} className="mt-5 space-y-4">
            <TaskStagePanel
              stage={value}
              empty={empty}
              withDateFilter={value !== 'packaging'}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function QueueTasksView() {
  const { t } = useTranslation();
  const filters = useListFilters({}, 300, undefined, { persistSearchInUrl: true });

  return (
    <div className="space-y-6">
      <TasksPageHeader
        title={t('tasks.queue.title')}
        description={t('tasks.queue.description')}
        glossaryVariant="washer"
      />
      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t('tasks.queue.searchPlaceholder')}
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />
      <PaginatedListView<QueueItem>
        bare
        queryKey={queryKeys.orders.workQueue(filters.params)}
        url="/orders/items/queue"
        params={filters.params}
        emptyTitle={t('tasks.queue.empty')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(items) => (
          <div className="space-y-4">
            {items.map((item) => (
              <QueueItemCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}

export function TasksPage() {
  const user = useAuthStore((s) => s.user);
  const role = user?.role;

  if (role === 'driver') return <DriverTasksView />;
  if (role === 'on_site_washer') return <OnSiteTasksView />;
  // Yuvish / qadoqlash / menejer nazorati — o‘z bo‘lim sahifasida.
  if (role === 'washer' || role === 'manager' || role === 'company_admin') {
    return <Navigate to="/workshop/wash" replace />;
  }
  if (role === 'packager') return <Navigate to="/workshop/pack" replace />;
  if (role === 'operator') return <Navigate to="/ready-orders" replace />;

  return <Navigate to="/" replace />;
}
