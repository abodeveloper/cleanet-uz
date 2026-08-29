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
import { useActionAccess } from '@/modules/companies';
import { useTranslation } from '@/i18n';
import {
  DashboardHero,
  MetricCard,
  AttentionCard,
  SectionHeading,
  MyEarningsCards,
} from './_components';

export function PackagerDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';
  const { canIntake, canAccessWarehouse } = useActionAccess();

  const tasks = useTasksSummary(true).data;
  const ready = useOperatorReadyCounts().data;
  const warehousePending = useWarehouseCounts(
    { status: 'pending_storage' },
    canAccessWarehouse,
  ).data;
  const intakeCount = useIntakeCount(canIntake).data?.count ?? 0;

  const pendingStorageCount = warehousePending?.total ?? 0;
  const packagingQueue = tasks?.queueItems ?? 0;

  const attentionCards = [
    canIntake ? (
      <AttentionCard
        key="intake"
        icon={Inbox}
        label={t('dashboard.attention.pendingIntake')}
        count={intakeCount}
        hint={t('dashboard.attentionHints.pendingIntake')}
        to="/intake"
        tone="amber"
        emptyLabel={t('dashboard.attention.noIntake')}
      />
    ) : null,
    canAccessWarehouse ? (
      <AttentionCard
        key="warehouse"
        icon={Archive}
        label={t('dashboard.attention.pendingStorage')}
        count={pendingStorageCount}
        hint={t('dashboard.attentionHints.pendingStorage')}
        to="/warehouse"
        tone="amber"
        emptyLabel={t('dashboard.attention.noPendingStorage')}
      />
    ) : null,
    <AttentionCard
      key="packaging"
      icon={ListChecks}
      label={t('dashboard.attention.packagingQueue')}
      count={packagingQueue}
      hint={t('dashboard.attentionHints.packagingQueue')}
      to="/tasks"
      tone="blue"
      emptyLabel={t('dashboard.attention.noPackagingQueue')}
    />,
  ].filter(Boolean);

  const metricCards = [
    <MetricCard
      key="queue"
      label={t('dashboard.metric.packagingQueue')}
      value={packagingQueue}
      hint={t('dashboard.metricHints.packagingQueue')}
      icon={ListChecks}
      tone="blue"
      to="/tasks"
    />,
    <MetricCard
      key="today"
      label={t('dashboard.metric.packagedToday')}
      value={tasks?.doneToday ?? 0}
      hint={t('dashboard.metricHints.packagedToday')}
      icon={CheckCircle2}
      tone="green"
    />,
    <MetricCard
      key="ready"
      label={t('dashboard.metric.readyOrders')}
      value={ready?.scheduled ?? 0}
      hint={t('dashboard.metricHints.readyOrders')}
      icon={PackageCheck}
      tone="teal"
      to="/ready-orders"
    />,
    canAccessWarehouse ? (
      <MetricCard
        key="warehouse"
        label={t('dashboard.metric.warehousePending')}
        value={pendingStorageCount}
        hint={t('dashboard.metricHints.warehousePending')}
        icon={Archive}
        tone="violet"
        to="/warehouse"
      />
    ) : null,
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <DashboardHero
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.packager.heroSubtitle')}
        icon={Package}
        cta={{ to: '/tasks', label: t('dashboard.action.workQueue'), icon: ClipboardList }}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metricCards}
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.myStats.title')}</SectionHeading>
        <MyEarningsCards />
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.attention')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {attentionCards}
        </div>
      </div>
    </div>
  );
}
