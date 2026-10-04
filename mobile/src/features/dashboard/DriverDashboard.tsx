import { useRouter } from 'expo-router';
import {
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock,
  Package,
  TriangleAlert,
  Truck,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useDeliveryUrgencyCounts, useTasksSummary, getDriverPhaseOpenCounts } from '@/modules/orders';
import {
  Card,
  Divider,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
} from '~/components/ui';
import { AttentionRow } from '~/features/dashboard/AttentionRow';
import { SectionLabel } from '~/features/dashboard/HeroActionCard';
import { MyStatsSection } from '~/features/dashboard/MyStatsSection';
import { TasksHero } from '~/features/dashboard/TasksHero';
import { useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';
import { MyTodayCard } from '~/features/dashboard/MyTodayCard';

/** Haydovchi — vazifalar, yetkazish shoshilinchligi va topshirilmagan naqd. */
export function DriverDashboard() {
  const { t } = useTranslation();
  const router = useRouter();

  const summary = useTasksSummary(true);
  // Shoshilinchlik ikki bosqichdan yig'iladi: navbatdagi va o'ziga tayinlangan.
  const pool = useDeliveryUrgencyCounts({ phase: 'delivery', stage: 'pool' });
  const assigned = useDeliveryUrgencyCounts({
    phase: 'delivery',
    stage: 'assigned',
  });

  if (summary.isLoading) return <SkeletonMetrics count={4} />;

  const data = summary.data;
  const overdue = (pool.data?.overdue ?? 0) + (assigned.data?.overdue ?? 0);
  const today = (pool.data?.today ?? 0) + (assigned.data?.today ?? 0);
  const upcoming = (pool.data?.upcoming ?? 0) + (assigned.data?.upcoming ?? 0);
  const pendingCashCount = data?.pendingCashCount ?? 0;
  const pendingCashAmount = data?.pendingCashAmount ?? '0';
  const pickupCounts = getDriverPhaseOpenCounts(data?.driverStages?.pickup);
  const deliveryCounts = getDriverPhaseOpenCounts(data?.driverStages?.delivery);

  const openDelivery = () => router.push('/tasks?phase=delivery');

  return (
    <View className="gap-5">
      <TasksHero
        subtitle={t('dashboard.driver.heroSubtitle')}
        icon={Truck}
        actionKey="dashboard.action.myTasks"
      />
      {/* Rag'bat rejasi / maqsadi — faol qoida bo'lmasa chizilmaydi. */}
      <MyTodayCard />

      <View className="gap-2">
        <SectionLabel>{t('dashboard.section.attention')}</SectionLabel>
        <Card padded={false}>
          <AttentionRow
            label={t('dashboard.attention.pendingCashHandover')}
            count={pendingCashCount}
            amount={formatMoney(pendingCashAmount)}
            icon={Banknote}
            tooltip={t('dashboard.attentionHints.pendingCashHandover')}
            emptyLabel={t('dashboard.attention.noPendingCash')}
            onPress={() => router.push('/my-cash')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.overdueDelivery')}
            count={overdue}
            icon={TriangleAlert}
            tone="destructive"
            tooltip={t('dashboard.attentionHints.overdueDelivery')}
            emptyLabel={t('dashboard.attention.onTrack')}
            onPress={openDelivery}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.todayDelivery')}
            count={today}
            icon={Clock}
            tooltip={t('dashboard.attentionHints.todayDelivery')}
            emptyLabel={t('dashboard.attention.onTrack')}
            onPress={openDelivery}
          />
        </Card>
      </View>

      <View className="gap-2">
        <SectionLabel>{t('mobile.home.overview')}</SectionLabel>
        <MetricGrid>
          <MetricCard
            label={t('dashboard.metric.pickup')}
            value={`${formatNumber(pickupCounts.mine)} / ${formatNumber(pickupCounts.total)}`}
            hint={t('dashboard.metric.mineAndTotal')}
            tooltip={t('dashboard.metricHints.pickup')}
            icon={Package}
            tone="primary"
            onPress={() => router.push('/tasks?phase=pickup')}
          />
          <MetricCard
            label={t('dashboard.metric.delivery')}
            value={`${formatNumber(deliveryCounts.mine)} / ${formatNumber(deliveryCounts.total)}`}
            hint={t('dashboard.metric.mineAndTotal')}
            tooltip={t('dashboard.metricHints.delivery')}
            icon={Truck}
            tone="warning"
            onPress={openDelivery}
          />
          <MetricCard
            label={t('dashboard.metric.urgent')}
            value={formatNumber(overdue)}
            tooltip={t('dashboard.metricHints.urgent')}
            icon={TriangleAlert}
            tone={overdue > 0 ? 'destructive' : 'default'}
            onPress={openDelivery}
          />
          <MetricCard
            label={t('dashboard.metric.deliveredToday')}
            value={formatNumber(data?.deliveredToday ?? 0)}
            tooltip={t('dashboard.metricHints.deliveredToday')}
            icon={CheckCircle2}
            tone="success"
          />
        </MetricGrid>
      </View>

      <View className="gap-2">
        <SectionLabel>{t('dashboard.section.deliveryUrgency')}</SectionLabel>
        <MetricGrid>
          <MetricCard
            label={t('dashboard.metric.overdue')}
            value={formatNumber(overdue)}
            tooltip={t('dashboard.metricHints.overdue')}
            icon={TriangleAlert}
            tone={overdue > 0 ? 'destructive' : 'default'}
            onPress={openDelivery}
          />
          <MetricCard
            label={t('dashboard.metric.today')}
            value={formatNumber(today)}
            tooltip={t('dashboard.metricHints.today')}
            icon={Clock}
            tone="warning"
            onPress={openDelivery}
          />
          <MetricCard
            label={t('dashboard.metric.upcoming')}
            value={formatNumber(upcoming)}
            tooltip={t('dashboard.metricHints.upcoming')}
            icon={CalendarClock}
            tone="primary"
            onPress={openDelivery}
          />
        </MetricGrid>
      </View>

      <MyStatsSection />
    </View>
  );
}
