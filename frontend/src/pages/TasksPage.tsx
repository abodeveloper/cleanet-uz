import {
  ClipboardList,
  List,
  Map as MapIcon,
  Package,
  Route,
  Truck,
} from 'lucide-react';
import {
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { useUrlTabs, useDriverTaskTabs } from '@/hooks/useUrlTabs';
import { MyVehicleStrip } from '@/components/vehicles/MyVehicleStrip';
import { TransferRequestsCard } from './tasks/TransferRequestsCard';
import { DriverDutyRow } from './tasks/DriverDutyRow';
import { DriverTripBar } from './tasks/DriverTripBar';
import { useDriverTrip } from '@/modules/orders/hooks/useDriverTrip';
import { useAuthStore } from '@/stores/auth-store';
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
import { DriverRouteView } from './tasks/DriverRouteView';
import { DriverTasksMap } from './tasks/DriverTasksMap';
import { OnSiteTasksList } from './tasks/OnSiteTasksList';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';
import type { StatusGlossaryVariant } from '@/components/orders/StatusGlossaryDialog';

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
  // Safar holati kelmaguncha kartada uning o'rni chizilmaydi.
  const tripData = useDriverTrip().data;
  const stageCounts = tasksSummary?.driverStages;
  const { phase, stage, setPhase, setStage, routeView, showRoute } = useDriverTaskTabs();
  // Ro‘yxat | Xarita — sahifa tepasida (Mashinalar kabi). Xarita barcha
  // ochiq vazifalar + mashina GPS; bosqich filtri faqat ro‘yxatda.
  const [view, setView] = useUrlTabs('view', ['list', 'map'] as const, 'list');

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

  // «Bugungi reys» — odatiy tab: olib kelish va yetkazish bitta ro'yxatda.
  const mainPhases = [
    { value: 'route' as const, icon: Route, label: t('tasks.driver.routeTab') },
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
      {/* «Bugungi ishim»: ish kuni, mashina va safar bitta kartada. */}
      <MyVehicleStrip header={<DriverDutyRow />}>
        {tripData ? <DriverTripBar embedded /> : null}
      </MyVehicleStrip>
      {/* Hamkasbdan kelgan / hamkasbga yuborilgan berish takliflari. */}
      <TransferRequestsCard />
      <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="list" className={segmentTabsTrigger}>
              <List className="size-4 shrink-0 opacity-70" />
              {t('tasks.driver.viewList')}
            </TabsTrigger>
            <TabsTrigger value="map" className={segmentTabsTrigger}>
              <MapIcon className="size-4 shrink-0 opacity-70" />
              {t('tasks.driver.viewMap')}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {view === 'map' ? (
        <DriverTasksMap />
      ) : (
        <Tabs
          value={routeView ? 'route' : phase}
          onValueChange={(v) => (v === 'route' ? showRoute() : setPhase(v as typeof phase))}
        >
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

          <TabsContent value="route" className="mt-5 space-y-5">
            <DriverRouteView />
          </TabsContent>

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
                    // Tarix tabi («Sexga qabul qilingan») son ko'rsatmaydi —
                    // u bajarilgan ish, kamaymaydi va ish navbatidek o'qilardi.
                    count={value === 'picked_up' ? undefined : getPickupStageCount(value)}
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
                    count={value === 'delivered' ? undefined : getDeliveryStageCount(value)}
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
      )}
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
