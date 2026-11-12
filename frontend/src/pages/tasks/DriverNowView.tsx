import { AlertTriangle, Banknote, ClipboardList, MapPin, Navigation, Route, Truck } from 'lucide-react';
import { InfoCallout, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MyVehicleStrip } from '@/components/vehicles/MyVehicleStrip';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { useTasksSummary } from '@/modules/orders';
import { useDriverRoute, useSetDriverVanFull } from '@/modules/orders/hooks/useDriverRoute';
import { useDriverRoutePlan } from '@/modules/orders/hooks/useDriverRoutePlan';
import { useDriverTrip } from '@/modules/orders/hooks/useDriverTrip';
import {
  DRIVER_NOW_TABS,
  driverRemainingStops,
  driverTodayKeys,
  driverVanCounts,
} from '@/modules/orders/utils/driver-now';
import { shouldShowDriverTripBar } from '@/modules/orders/utils/driver-trip';
import { MetricCard } from '../dashboard/_components';
import { useDriverFlow } from '@/modules/orders/hooks/useDriverFlow';
import { DriverDutyRow } from './DriverDutyRow';
import { DriverFlowBar } from './DriverFlowBar';
import { DriverRouteView } from './DriverRouteView';
import { DriverTripBar } from './DriverTripBar';
import { DriverVanSection } from './DriverVanSection';
import { taskMainTabsList, taskMainTabsShell, taskMainTabsTrigger } from './TaskTabStyles';
import { TransferRequestsCard } from './TransferRequestsCard';

/**
 * «Hozir» — haydovchining ish ekrani. Tepada doim ko'rinadigan to'rt raqam,
 * ostida uch savol alohida: nima qilaman, mashinada nima bor, keyin qayerga.
 * Kun manzarasi «Reja» da, kun xulosasi Bosh sahifada.
 */
export function DriverNowView() {
  const { t } = useTranslation();
  const tripData = useDriverTrip().data;
  const dutyActive = isDutyActive(useMyDuty().data);
  const showTripBar = !!tripData && shouldShowDriverTripBar({ dutyActive, hasTrip: !!tripData.trip });
  const [urlTab, setTab] = useUrlTabs('tab', DRIVER_NOW_TABS, 'current');
  const { step } = useDriverFlow();
  // «Keyingi manzillar» faqat yo'lda: undan oldin reysning o'zi ko'rinib turadi.
  const showNext = step === 'road';
  const tab = urlTab === 'next' && !showNext ? 'current' : urlTab;
  const summary = useTasksSummary().data;
  const route = useDriverRoute().data;
  const setFull = useSetDriverVanFull();
  const order = route?.order ?? [];
  const plan = useDriverRoutePlan('mixed', order, order.length > 0).data;
  const van = driverVanCounts(summary?.driverStages);
  const remaining = driverRemainingStops(driverTodayKeys(route), Boolean(summary?.activeStop));
  // «Keyingi manzillar» — hozirgi mijozsiz (u «Hozirgi ish» da).
  const nextCount = driverRemainingStops(driverTodayKeys(route), false);
  const late = plan?.summary.lateCount ?? 0;

  const tabs = [
    { value: 'current' as const, icon: ClipboardList, label: t('tasks.driver.nowScreen.tabCurrent') },
    { value: 'van' as const, icon: Truck, label: `${t('tasks.driver.nowScreen.tabVan')} (${van.total})` },
    ...(showNext
      ? [{ value: 'next' as const, icon: Route, label: `${t('tasks.driver.nowScreen.tabNext')} (${nextCount})` }]
      : []),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('tasks.driver.nowScreen.title')}
        description={t('tasks.driver.nowScreen.description')}
        icon={Navigation}
      />
      <MyVehicleStrip header={<DriverDutyRow />}>
        {showTripBar ? <DriverTripBar embedded /> : null}
      </MyVehicleStrip>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label={t('tasks.driver.nowScreen.tabVan')}
          value={String(van.total)}
          icon={Truck}
          tone="blue"
          to="/tasks?tab=van"
        />
        <MetricCard
          label={t('tasks.driver.nowScreen.metricLeft')}
          value={String(remaining)}
          icon={MapPin}
          tone="blue"
          to={showNext ? '/tasks?tab=next' : '/tasks/plan'}
        />
        <MetricCard
          label={t('tasks.driver.nowScreen.metricLate')}
          value={String(late)}
          icon={AlertTriangle}
          tone={late > 0 ? 'red' : 'blue'}
          to={showNext ? '/tasks?tab=next' : '/tasks/plan'}
        />
        <MetricCard
          label={t('tasks.driver.nowScreen.metricCash')}
          value={formatMoney(summary?.pendingCashAmount ?? '0')}
          icon={Banknote}
          tone="blue"
          to="/my-cash"
        />
      </div>
      <DriverFlowBar />
      <TransferRequestsCard />
      {route?.vanFull || route?.skippedLoad ? (
        <InfoCallout tone="warning">
          <span className="flex flex-wrap items-center justify-between gap-2">
            {t(route.vanFull ? 'tasks.driver.nowScreen.vanFullBanner' : 'tasks.driver.nowScreen.skipLoadBanner', {
              count: route.leftAtWorkshop ?? 0,
            })}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={setFull.isPending}
              onClick={() => setFull.mutate({ full: false })}
            >
              {t('tasks.driver.nowScreen.vanFullUndo')}
            </Button>
          </span>
        </InfoCallout>
      ) : null}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <div className={taskMainTabsShell}>
          <TabsList className={taskMainTabsList}>
            {tabs.map(({ value, icon: Icon, label }) => (
              <TabsTrigger key={value} value={value} className={taskMainTabsTrigger}>
                <Icon className="size-4" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="current" className="mt-5">
          <DriverRouteView view={step === 'route' ? 'plan' : 'current'} />
        </TabsContent>
        <TabsContent value="van" className="mt-5">
          <DriverVanSection />
        </TabsContent>
        {showNext ? (
          <TabsContent value="next" className="mt-5">
            <DriverRouteView view="next" />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}
