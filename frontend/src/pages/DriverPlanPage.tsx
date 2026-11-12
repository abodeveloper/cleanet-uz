import { CalendarDays, List, Map as MapIcon } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import {
  FilterCountChips,
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { useTasksSummary } from '@/modules/orders';
import { useDriverRoute } from '@/modules/orders/hooks/useDriverRoute';
import { WORKSHOP_STOP_KEY } from '@/modules/orders/utils/workshop-stop';
import { DRIVER_PLAN_DAYS, type DriverPlanDay, driverTodayKeys } from '@/modules/orders/utils/driver-now';
import { useAuthStore } from '@/stores/auth-store';
import { useDriverPlanRows } from '@/modules/orders/hooks/useDriverPlanRows';
import { DriverPlanDayList } from './tasks/DriverPlanDayList';
import { DriverRouteView } from './tasks/DriverRouteView';
import { DriverTasksList } from './tasks/DriverTasksList';
import { DriverTasksMap } from './tasks/DriverTasksMap';

const VIEWS = ['list', 'map'] as const;

/** «Reja» — kun va korxona manzarasi; bajariladigan ish «Hozir» da. */
export function DriverPlanPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const [view, setView] = useUrlTabs('view', VIEWS, 'list');
  const [day, setDay] = useUrlTabs<DriverPlanDay>('day', DRIVER_PLAN_DAYS, 'today');
  const summary = useTasksSummary().data;
  const route = useDriverRoute().data;
  const { rows, loading } = useDriverPlanRows();
  if (role !== 'driver') return <Navigate to="/tasks" replace />;

  const stages = summary?.driverStages;
  const queue = (stages?.pickup?.pool ?? 0) + (stages?.delivery?.pool ?? 0);
  const countOf = (d: DriverPlanDay) =>
    d === 'today'
      ? driverTodayKeys(route).filter((key) => key !== WORKSHOP_STOP_KEY).length
      : d === 'queue'
        ? queue
        : rows.filter((row) => row.day === d).length;
  const label = (d: DriverPlanDay) =>
    d === 'queue' ? t('tasks.driver.nowScreen.queue') : t(`tasks.driver.routeDay.${d}`);
  // «Bugun» va «Navbat» doim, qolgan kun faqat ishi bo'lsa.
  const shown = DRIVER_PLAN_DAYS.filter((d) => d === 'today' || d === 'queue' || countOf(d) > 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('tasks.driver.nowScreen.planTitle')}
        description={t('tasks.driver.nowScreen.planDescription')}
        icon={CalendarDays}
      />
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
        <>
          <FilterCountChips
            activeValue={day}
            onSelect={(value) => setDay((value || 'today') as DriverPlanDay)}
            items={shown.map((d) => ({ value: d, label: label(d), count: countOf(d) }))}
          />
          {(summary?.otherDriversToday ?? 0) > 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('tasks.driver.nowScreen.others', { count: summary?.otherDriversToday ?? 0 })}
            </p>
          ) : null}
          {day === 'today' ? (
            <DriverRouteView view="plan" />
          ) : day === 'queue' ? (
            <div className="space-y-6">
              <section className="space-y-3">
                <h2 className="text-sm font-semibold">{t('tasks.driver.nowScreen.queuePickup')}</h2>
                <DriverTasksList phase="pickup" stage="pool" hideUrgency empty={t('tasks.driver.pickupPoolEmpty')} />
              </section>
              <section className="space-y-3">
                <h2 className="text-sm font-semibold">{t('tasks.driver.nowScreen.queueDelivery')}</h2>
                <DriverTasksList phase="delivery" stage="pool" hideUrgency empty={t('tasks.driver.deliveryPoolEmpty')} />
              </section>
            </div>
          ) : (
            <DriverPlanDayList rows={rows.filter((row) => row.day === day)} day={day} loading={loading} />
          )}
        </>
      )}
    </div>
  );
}
