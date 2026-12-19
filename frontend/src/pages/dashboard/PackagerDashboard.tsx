import {
  ClipboardList,
  ListChecks,
  Package,
  CheckCircle2,
  PackageOpen,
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
  MyTodayCard,
  MyStatsHeading,
  MyEarningsCards,
} from './_components';

export function PackagerDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';
  const { canIntake, canAccessWarehouse, canDispatch } = useActionAccess();

  const tasks = useTasksSummary(true).data;
  const ready = useOperatorReadyCounts(canDispatch).data;
  const warehousePending = useWarehouseCounts(
    { status: 'pending_storage' },
    canAccessWarehouse,
  ).data;
  const intakeCount = useIntakeCount(canIntake).data?.count ?? 0;

  const pendingStorageCount = warehousePending?.total ?? 0;
  const packagingQueue = (tasks?.queueItems ?? 0) + (tasks?.dryingItems ?? 0);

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
    /*
     * Sexdan berish ham QO'L TEGISHI kutilayotgan ish, ya'ni e'tibor
     * ro'yxatining o'z joyi. Ilgari u faqat ko'rsatkichlar qatorida
     * turardi: raqam ko'rinardi-yu, «hozir nima qilishim kerak?» degan
     * savolga javob beradigan bo'limda yo'q edi. Ro'yxat huquq bo'yicha
     * ochiladi (`WAREHOUSE_DISPATCH`), rol bo'yicha emas.
     */
    canDispatch ? (
      <AttentionCard
        key="dispatch"
        icon={PackageOpen}
        label={t('nav.dispatch')}
        count={ready?.dispatch ?? 0}
        hint={t('tasks.dispatchPage.description')}
        to="/dispatch"
        tone="amber"
        emptyLabel={t('dashboard.attention.noDispatch')}
      />
    ) : null,
    <AttentionCard
      key="packaging"
      icon={ListChecks}
      label={t('dashboard.attention.packagingQueue')}
      count={packagingQueue}
      hint={t('dashboard.attentionHints.packagingQueue')}
      to="/workshop/pack"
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
      to="/workshop/pack"
    />,
    <MetricCard
      key="today"
      label={t('dashboard.metric.packagedToday')}
      value={tasks?.doneToday ?? 0}
      hint={t('dashboard.metricHints.packagedToday')}
      icon={CheckCircle2}
      tone="green"
    />,
    canDispatch ? (
      <MetricCard
        key="dispatch"
        label={t('nav.dispatch')}
        value={ready?.dispatch ?? 0}
        hint={t('tasks.dispatchPage.description')}
        icon={PackageOpen}
        tone="teal"
        to="/dispatch"
      />
    ) : null,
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
        scene="heroPackager"
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.packager.heroSubtitle')}
        icon={Package}
        cta={{ to: '/workshop/pack', label: t('dashboard.action.workQueue'), icon: ClipboardList }}
      />
      {/* Rag'bat va qayta yuvish — bir qatorli xulosa; batafsil «Natijalarim» da. */}
      <MyTodayCard />

      <div className="grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metricCards}
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.attention')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {attentionCards}
        </div>
      </div>

      {/* Joriy to'lov davridagi ulush, hajm, sifat va taxminiy haq. */}
      <div className="space-y-3">
        <MyStatsHeading />
        <MyEarningsCards />
      </div>
    </div>
  );
}
