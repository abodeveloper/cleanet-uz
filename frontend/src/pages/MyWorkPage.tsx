import { CheckCircle2, ClipboardList, Truck } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { PageHeader } from '@/components/common';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs, DRIVER_MY_WORK_TABS } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { useAuthStore } from '@/stores/auth-store';
import { isFieldRole } from '@/lib/role-access';
import {
  taskMainTabsList,
  taskMainTabsShell,
  taskMainTabsTrigger,
} from './tasks/TaskTabStyles';
import { DriverTasksList } from './tasks/DriverTasksList';
import { WorkQueueStagePanel } from './tasks/WorkQueueStagePanel';
import { OnSiteTasksList } from './tasks/OnSiteTasksList';

function DriverMyWorkView() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs('tab', DRIVER_MY_WORK_TABS, 'picked-up');

  const tabs = [
    {
      value: 'picked-up' as const,
      icon: CheckCircle2,
      label: t('tasks.driver.pickedUpSection'),
      empty: t('tasks.driver.pickedUpEmpty'),
    },
    {
      value: 'delivered' as const,
      icon: Truck,
      label: t('tasks.driver.tabs.deliveryDone'),
      empty: t('tasks.driver.deliveryDoneEmpty'),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('myWork.title')}
        description={t('myWork.descriptionDriver')}
        icon={ClipboardList}
      />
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
        <TabsContent value="picked-up" className="mt-5">
          <DriverTasksList phase="pickup" stage="picked_up" empty={tabs[0].empty} />
        </TabsContent>
        <TabsContent value="delivered" className="mt-5">
          <DriverTasksList
            phase="delivery"
            stage="delivered"
            empty={tabs[1].empty}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function WasherMyWorkView() {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('myWork.title')}
        description={t('myWork.descriptionWasher')}
        icon={ClipboardList}
      />
      <WorkQueueStagePanel stage="done" empty={t('tasks.queue.emptyDone')} />
    </div>
  );
}

function OnSiteMyWorkView() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('myWork.title')}
        description={t('tasks.onSite.description')}
        icon={ClipboardList}
      />
      <OnSiteTasksList stage="done" empty={t('tasks.onSite.empty.done')} />
    </div>
  );
}

function PackagerMyWorkView() {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('myWork.title')}
        description={t('myWork.descriptionPackager')}
        icon={ClipboardList}
      />
      <WorkQueueStagePanel stage="done" empty={t('tasks.queue.emptyDone')} />
    </div>
  );
}

export function MyWorkPage() {
  const role = useAuthStore((s) => s.user?.role);

  if (!isFieldRole(role)) {
    return <Navigate to="/tasks" replace />;
  }

  if (role === 'driver') return <DriverMyWorkView />;
  if (role === 'on_site_washer') return <OnSiteMyWorkView />;
  if (role === 'washer') return <WasherMyWorkView />;
  return <PackagerMyWorkView />;
}
