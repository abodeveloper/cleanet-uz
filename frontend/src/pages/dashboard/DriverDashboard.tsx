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
import { useTasksSummary, useDeliveryUrgencyCounts, getDriverPhaseOpenCounts } from '@/modules/orders';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  DashboardHero,
  MetricCard,
  AttentionCard,
  SectionHeading,
  MyEarningsCards,
  WorkCountShareValue,
  MyTodayCard,
} from './_components';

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
  const pickupCounts = getDriverPhaseOpenCounts(tasks?.driverStages?.pickup);
  const deliveryCounts = getDriverPhaseOpenCounts(tasks?.driverStages?.delivery);

  return (
    <div className="space-y-6">
      <DashboardHero
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.driver.heroSubtitle')}
        icon={Truck}
        cta={{ to: '/tasks', label: t('dashboard.action.myTasks'), icon: ClipboardList }}
      />
      {/* Rag'bat va qayta yuvish — bir qatorli xulosa; batafsil «Natijalarim» da. */}
      <MyTodayCard />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t('dashboard.metric.pickup')}
          value={
            <WorkCountShareValue
              count={pickupCounts.mine}
              share={pickupCounts.total}
            />
          }
          sub={t('dashboard.metric.mineAndTotal')}
          hint={t('dashboard.metricHints.pickup')}
          icon={Package}
          tone="blue"
          to="/tasks"
        />
        <MetricCard
          label={t('dashboard.metric.delivery')}
          value={
            <WorkCountShareValue
              count={deliveryCounts.mine}
              share={deliveryCounts.total}
            />
          }
          sub={t('dashboard.metric.mineAndTotal')}
          hint={t('dashboard.metricHints.delivery')}
          icon={Truck}
          tone="teal"
          to="/tasks?phase=delivery"
        />
        <MetricCard
          label={t('dashboard.metric.urgent')}
          value={overdueDelivery}
          hint={t('dashboard.metricHints.urgent')}
          icon={TriangleAlert}
          tone="red"
          to="/tasks?phase=delivery"
        />
        <MetricCard
          label={t('dashboard.metric.deliveredToday')}
          value={tasks?.deliveredToday ?? 0}
          hint={t('dashboard.metricHints.deliveredToday')}
          icon={CheckCircle2}
          tone="green"
        />
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.myStats.title')}</SectionHeading>
        <MyEarningsCards />
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.attention')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AttentionCard
            icon={Banknote}
            label={t('dashboard.attention.pendingCashHandover')}
            count={pendingCashCount}
            amount={formatMoney(pendingCashAmount)}
            hint={t('dashboard.attentionHints.pendingCashHandover')}
            to="/my-cash"
            tone="amber"
            emptyLabel={t('dashboard.attention.noPendingCash')}
          />
          <AttentionCard
            icon={TriangleAlert}
            label={t('dashboard.attention.overdueDelivery')}
            count={overdueDelivery}
            hint={t('dashboard.attentionHints.overdueDelivery')}
            to="/tasks?phase=delivery"
            tone="red"
            emptyLabel={t('dashboard.attention.onTrack')}
          />
          <AttentionCard
            icon={Clock}
            label={t('dashboard.attention.todayDelivery')}
            count={todayDelivery}
            hint={t('dashboard.attentionHints.todayDelivery')}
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
            hint={t('dashboard.metricHints.overdue')}
            icon={TriangleAlert}
            tone="red"
          />
          <MetricCard
            label={t('dashboard.metric.today')}
            value={todayDelivery}
            hint={t('dashboard.metricHints.today')}
            icon={Clock}
            tone="amber"
          />
          <MetricCard
            label={t('dashboard.metric.upcoming')}
            value={
              (deliveryPoolUrgency?.upcoming ?? 0) +
              (deliveryAssignedUrgency?.upcoming ?? 0)
            }
            hint={t('dashboard.metricHints.upcoming')}
            icon={CalendarClock}
            tone="blue"
          />
        </div>
      </div>
    </div>
  );
}
