import {
  ClipboardList,
} from 'lucide-react';
import {
  PageHeader,
} from '@/components/common';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useAuthStore } from '@/stores/auth-store';
import { Navigate, useSearchParams } from 'react-router-dom';
import { legacyDriverTaskHref } from '@/modules/orders/utils/driver-now';
import { DriverNowView } from './tasks/DriverNowView';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/i18n';
import { useTasksSummary } from '@/modules/orders';
import {
  taskMainTabsList,
  taskMainTabsShell,
  taskMainTabsTrigger,
  taskMainTabsCountBadge,
} from './tasks/TaskTabStyles';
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
      help={(compact) => <StatusGlossaryDialog compact={compact} variant={glossaryVariant} />}
    />
  );
}

function DriverTasksView() {
  const [params] = useSearchParams();
  // Eski tur/bosqich havolalari yangi joyiga (bildirishnoma, xatcho'p).
  const legacy = legacyDriverTaskHref(params.get('phase'), params.get('stage'), params.get('view'));
  if (legacy) return <Navigate to={legacy} replace />;
  return <DriverNowView />;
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
