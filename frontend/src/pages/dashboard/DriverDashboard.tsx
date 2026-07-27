import {
  ClipboardList,
  Package,
  Truck,
  TriangleAlert,
  CheckCircle2,
  Clock,
  CalendarClock,
  Banknote,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useTasksSummary, useDeliveryUrgencyCounts } from '@/modules/orders';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  DashboardHero,
  MetricCard,
  AttentionCard,
  SectionHeading,
  MyEarningsCards,
} from './_components';
import { MyReportsLink } from '@/pages/MyReportsPage';

export function DriverDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';

  const tasks = useTasksSummary(true).data;
  const deliveryPoolUrgency = useDeliveryUrgencyCounts(
    { phase: 'delivery', stage: 'pool' },
    true,
  ).data;
  const deliveryAssignedUrgency = useDeliveryUrgencyCounts(
    { phase: 'delivery', stage: 'assigned' },
    true,
  ).data;

  const overdueDelivery =
    (deliveryPoolUrgency?.overdue ?? 0) + (deliveryAssignedUrgency?.overdue ?? 0);
  const todayDelivery =
    (deliveryPoolUrgency?.today ?? 0) + (deliveryAssignedUrgency?.today ?? 0);
  const pendingCashCount = tasks?.pendingCashCount ?? 0;
  const pendingCashAmount = tasks?.pendingCashAmount ?? '0';

  return (
    <div className="space-y-6">
      <DashboardHero
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.driver.heroSubtitle')}
        icon={Truck}
        cta={{ to: '/tasks', label: t('dashboard.action.myTasks'), icon: ClipboardList }}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t('dashboard.metric.pickup')}
          value={tasks?.pickupTasks ?? 0}
          icon={Package}
          tone="blue"
          to="/tasks"
        />
        <MetricCard
          label={t('dashboard.metric.delivery')}
          value={tasks?.deliveryTasks ?? 0}
          icon={Truck}
          tone="teal"
          to="/tasks?phase=delivery"
        />
        <MetricCard
          label={t('dashboard.metric.urgent')}
          value={overdueDelivery}
          icon={TriangleAlert}
          tone="red"
          to="/tasks?phase=delivery"
        />
        <MetricCard
          label={t('dashboard.metric.deliveredToday')}
          value={tasks?.deliveredToday ?? 0}
          icon={CheckCircle2}
          tone="green"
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
            icon={Banknote}
            label={t('dashboard.attention.pendingCashHandover')}
            count={pendingCashCount}
            amount={formatMoney(pendingCashAmount)}
            to="/my-cash"
            tone="amber"
            emptyLabel={t('dashboard.attention.noPendingCash')}
          />
          <AttentionCard
            icon={TriangleAlert}
            label={t('dashboard.attention.overdueDelivery')}
            count={overdueDelivery}
            to="/tasks?phase=delivery"
            tone="red"
            emptyLabel={t('dashboard.attention.onTrack')}
          />
          <AttentionCard
            icon={Clock}
            label={t('dashboard.attention.todayDelivery')}
            count={todayDelivery}
            to="/tasks?phase=delivery"
            tone="amber"
            emptyLabel={t('dashboard.attention.onTrack')}
          />
        </div>
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.deliveryUrgency')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard
            label={t('dashboard.metric.overdue')}
            value={overdueDelivery}
            icon={TriangleAlert}
            tone="red"
          />
          <MetricCard
            label={t('dashboard.metric.today')}
            value={todayDelivery}
            icon={Clock}
            tone="amber"
          />
          <MetricCard
            label={t('dashboard.metric.upcoming')}
            value={
              (deliveryPoolUrgency?.upcoming ?? 0) +
              (deliveryAssignedUrgency?.upcoming ?? 0)
            }
            icon={CalendarClock}
            tone="blue"
          />
        </div>
      </div>
    </div>
  );
}
