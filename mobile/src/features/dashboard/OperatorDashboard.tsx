import { useRouter } from 'expo-router';
import {
  Archive,
  CheckCircle2,
  Clock,
  PackageCheck,
  PhoneCall,
  Plus,
  ShoppingBag,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useFollowUpCounts, useQualityStats } from '@/modules/follow-ups';
import {
  useOperatorReadyCounts,
  useWarehouseCounts,
} from '@/modules/orders';
import { useDashboardStats } from '@/modules/reports';
import { useSubscriptionWriteBlocked } from '@/modules/subscription';
import {
  Button,
  Callout,
  Card,
  Divider,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
} from '~/components/ui';
import { AttentionRow } from '~/features/dashboard/AttentionRow';
import {
  HeroActionCard,
  SectionLabel,
} from '~/features/dashboard/HeroActionCard';
import { MyStatsSection } from '~/features/dashboard/MyStatsSection';
import { useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';

/** Operator — buyurtma ochish + e'tibor + asosiy raqamlar. */
export function OperatorDashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const stats = useDashboardStats(true);
  const followUps = useFollowUpCounts();
  const qualityStats = useQualityStats();
  const ready = useOperatorReadyCounts();
  const warehouse = useWarehouseCounts();
  const writeBlocked = useSubscriptionWriteBlocked();

  if (stats.isLoading) return <SkeletonMetrics count={4} />;

  const data = stats.data;
  const callsDue =
    (followUps.data?.overdue ?? 0) + (followUps.data?.today ?? 0);
  const qualityCallsDue =
    (qualityStats.data?.queue.overdue ?? 0) +
    (qualityStats.data?.queue.today ?? 0);
  const overdueDelivery = ready.data?.urgency?.overdue ?? 0;
  const unscheduled = ready.data?.unscheduled ?? 0;
  const warehouseTotal = warehouse.data?.total ?? 0;
  const warehouseOverdue = warehouse.data?.overdue ?? 0;

  return (
    <View className="gap-5">
      <HeroActionCard
        title={t('dashboard.quickAction.title')}
        subtitle={t('dashboard.quickAction.description')}
        icon={Plus}
      >
        {writeBlocked ? (
          <Callout
            tone="warning"
            title={t('subscription.locked.title')}
            description={t('subscription.blocked.hint')}
          />
        ) : (
          <Button
            label={t('dashboard.quickAction.button')}
            icon={Plus}
            size="lg"
            fullWidth
            haptic="medium"
            onPress={() => router.push('/orders/new')}
          />
        )}
      </HeroActionCard>

      <View className="gap-2">
        <SectionLabel>{t('dashboard.section.attention')}</SectionLabel>
        <Card padded={false}>
          <AttentionRow
            label={t('dashboard.attention.callbacksDue')}
            count={callsDue}
            icon={PhoneCall}
            tooltip={t('dashboard.attentionHints.callbacksDue')}
            emptyLabel={t('dashboard.attention.noCallbacks')}
            onPress={() => router.push('/follow-ups?tab=queue&urgency=overdue')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.qualityCallsDue')}
            count={qualityCallsDue}
            icon={Sparkles}
            tooltip={t('dashboard.attentionHints.qualityCallsDue')}
            emptyLabel={t('dashboard.attention.noQualityCalls')}
            onPress={() => router.push('/follow-ups?tab=quality')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.overdueDelivery')}
            count={overdueDelivery}
            icon={Truck}
            tooltip={t('dashboard.attentionHints.overdueDelivery')}
            emptyLabel={t('dashboard.attention.onTrack')}
            tone="destructive"
            onPress={() =>
              router.push('/ready-orders?tab=scheduled&urgency=overdue')
            }
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.attention.warehouseDue')}
            count={warehouseOverdue}
            icon={Clock}
            tooltip={t('dashboard.attentionHints.warehouseDue')}
            emptyLabel={t('dashboard.attention.onTrack')}
            onPress={() => router.push('/warehouse')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.metric.readyToSchedule')}
            count={unscheduled}
            icon={PackageCheck}
            tooltip={t('dashboard.attentionHints.readyToSchedule')}
            emptyLabel={t('dashboard.attention.onTrack')}
            onPress={() => router.push('/ready-orders?tab=unscheduled')}
          />
        </Card>
      </View>

      <View className="gap-2">
        <SectionLabel>{t('mobile.home.overview')}</SectionLabel>
        <MetricGrid>
          <MetricCard
            label={t('dashboard.operator.todayOrders')}
            value={formatNumber(data?.todayOrders ?? 0)}
            tooltip={t('dashboard.metricHints.todayOrders')}
            icon={ShoppingBag}
            tone="primary"
            onPress={() => router.push('/orders')}
          />
          <MetricCard
            label={t('dashboard.metric.ordersInProgress')}
            value={formatNumber(data?.pendingOrders ?? 0)}
            tooltip={t('dashboard.metricHints.ordersInProgress')}
            icon={ShoppingBag}
            tone="warning"
            onPress={() => router.push('/orders')}
          />
          <MetricCard
            label={t('dashboard.metric.readyToSchedule')}
            value={formatNumber(unscheduled)}
            tooltip={t('dashboard.metricHints.readyToSchedule')}
            icon={PackageCheck}
            onPress={() => router.push('/ready-orders?tab=unscheduled')}
          />
          <MetricCard
            label={t('dashboard.metric.completedToday')}
            value={formatNumber(data?.todayCompleted ?? 0)}
            tooltip={t('dashboard.metricHints.completedToday')}
            icon={CheckCircle2}
            tone="success"
          />
          <MetricCard
            label={t('dashboard.metric.warehouse')}
            value={formatNumber(warehouseTotal)}
            tooltip={t('dashboard.metricHints.warehouse')}
            icon={Archive}
            tone="primary"
            onPress={() => router.push('/warehouse')}
          />
          <MetricCard
            label={t('dashboard.stats.customers')}
            value={formatNumber(data?.totalCustomers ?? 0)}
            tooltip={t('dashboard.metricHints.customers')}
            hint={t('dashboard.metric.todaySub', {
              count: data?.todayNewCustomers ?? 0,
            })}
            icon={Users}
            onPress={() => router.push('/customers')}
          />
        </MetricGrid>
      </View>

      <MyStatsSection variant="pay" />
    </View>
  );
}
