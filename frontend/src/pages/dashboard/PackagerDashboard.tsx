import {
  ClipboardList,
  ListChecks,
  Package,
  CheckCircle2,
  PackageCheck,
  Archive,
  Inbox,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import {
  useTasksSummary,
  useOperatorReadyCounts,
  useWarehouseCounts,
  useIntakeCount,
} from '@/modules/orders';
import { useTranslation } from '@/i18n';
import {
  DashboardHero,
  MetricCard,
  AttentionCard,
  SectionHeading,
  MyEarningsCards,
} from './_components';
import { MyReportsLink } from '@/pages/MyReportsPage';

export function PackagerDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';

  const tasks = useTasksSummary(true).data;
  const ready = useOperatorReadyCounts().data;
  const warehousePending = useWarehouseCounts({ status: 'pending_storage' }).data;
  const intakeCount = useIntakeCount().data?.count ?? 0;

  const pendingStorageCount = warehousePending?.total ?? 0;
  const packagingQueue = tasks?.queueItems ?? 0;

  return (
    <div className="space-y-6">
      <DashboardHero
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.packager.heroSubtitle')}
        icon={Package}
        cta={{ to: '/tasks', label: t('dashboard.action.workQueue'), icon: ClipboardList }}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t('dashboard.metric.packagingQueue')}
          value={packagingQueue}
          icon={ListChecks}
          tone="blue"
          to="/tasks"
        />
        <MetricCard
          label={t('dashboard.metric.packagedToday')}
          value={tasks?.doneToday ?? 0}
          icon={CheckCircle2}
          tone="green"
        />
        <MetricCard
          label={t('dashboard.metric.readyOrders')}
          value={ready?.scheduled ?? 0}
          icon={PackageCheck}
          tone="teal"
          to="/ready-orders"
        />
        <MetricCard
          label={t('dashboard.metric.warehousePending')}
          value={pendingStorageCount}
          icon={Archive}
          tone="violet"
          to="/warehouse"
        />
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.myStats.title')}</SectionHeading>
        <MyEarningsCards />
        <MyReportsLink />
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.attention')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AttentionCard
            icon={Inbox}
            label={t('dashboard.attention.pendingIntake')}
            count={intakeCount}
            to="/intake"
            tone="amber"
            emptyLabel={t('dashboard.attention.noIntake')}
          />
          <AttentionCard
            icon={Archive}
            label={t('dashboard.attention.pendingStorage')}
            count={pendingStorageCount}
            to="/warehouse"
            tone="amber"
            emptyLabel={t('dashboard.attention.noPendingStorage')}
          />
          <AttentionCard
            icon={ListChecks}
            label={t('dashboard.attention.packagingQueue')}
            count={packagingQueue}
            to="/tasks"
            tone="blue"
            emptyLabel={t('dashboard.attention.noPackagingQueue')}
          />
        </div>
      </div>
    </div>
  );
}
