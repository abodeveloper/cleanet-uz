import { useRouter } from 'expo-router';
import {
  Archive,
  CheckCircle2,
  Inbox,
  ListChecks,
  Package,
  PackageCheck,
  PackageOpen,
} from 'lucide-react-native';
import { View } from 'react-native';
import {
  useIntakeCount,
  useOperatorReadyCounts,
  useTasksSummary,
  useWarehouseCounts,
} from '@/modules/orders';
import { useActionAccess } from '@/modules/companies/hooks/useCompanyBranding';
import {
  Card,
  Divider,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
} from '~/components/ui';
import { AttentionRow } from '~/features/dashboard/AttentionRow';
import { SectionLabel } from '~/features/dashboard/HeroActionCard';
import { TasksHero } from '~/features/dashboard/TasksHero';
import { useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';
import { MyTodayCard } from '~/features/dashboard/MyTodayCard';
import { MyStatsSection } from '~/features/dashboard/MyStatsSection';

/** Qadoqlovchi — qadoqlash navbati, tayyor buyurtma va (ruxsat bo'lsa) ombor/qabul. */
export function PackagerDashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { canIntake, canAccessWarehouse, canDispatch } = useActionAccess();

  const summary = useTasksSummary(true);
  const ready = useOperatorReadyCounts(canDispatch);
  const pendingStorage = useWarehouseCounts(
    { status: 'pending_storage' },
    canAccessWarehouse,
  );
  const intake = useIntakeCount(canIntake);

  if (summary.isLoading) return <SkeletonMetrics count={4} />;

  const data = summary.data;
  const packagingQueue = data?.queueItems ?? 0;
  const pendingStorageCount = pendingStorage.data?.total ?? 0;
  const intakeCount = intake.data?.count ?? 0;

  return (
    <View className="gap-5">
      <TasksHero
        subtitle={t('dashboard.packager.heroSubtitle')}
        icon={Package}
        actionKey="dashboard.action.workQueue"
      />
      {/* Rag'bat rejasi / maqsadi — faol qoida bo'lmasa chizilmaydi. */}
      <MyTodayCard />

      <View className="gap-2">
        <SectionLabel>{t('dashboard.section.attention')}</SectionLabel>
        <Card padded={false}>
          {canIntake ? (
            <>
              <AttentionRow
                label={t('dashboard.attention.pendingIntake')}
                count={intakeCount}
                icon={Inbox}
                tooltip={t('dashboard.attentionHints.pendingIntake')}
                emptyLabel={t('dashboard.attention.noIntake')}
                onPress={() => router.push('/intake')}
              />
              <Divider inset />
            </>
          ) : null}
          {canAccessWarehouse ? (
            <>
              <AttentionRow
                label={t('dashboard.attention.pendingStorage')}
                count={pendingStorageCount}
                icon={Archive}
                tooltip={t('dashboard.attentionHints.pendingStorage')}
                emptyLabel={t('dashboard.attention.noPendingStorage')}
                onPress={() => router.push('/warehouse')}
              />
              <Divider inset />
            </>
          ) : null}
          {/* Sexdan berish — qo'l tegishi kutilayotgan ish, shuning uchun
              ko'rsatkich emas, e'tibor ro'yxatida ham turadi (web bilan
              bir xil tarkib). */}
          {canDispatch ? (
            <>
              <AttentionRow
                label={t('nav.dispatch')}
                count={ready.data?.dispatch ?? 0}
                icon={PackageOpen}
                tooltip={t('tasks.dispatchPage.description')}
                emptyLabel={t('dashboard.attention.noDispatch')}
                onPress={() => router.push('/dispatch')}
              />
              <Divider inset />
            </>
          ) : null}
          <AttentionRow
            label={t('dashboard.attention.packagingQueue')}
            count={packagingQueue}
            icon={ListChecks}
            tooltip={t('dashboard.attentionHints.packagingQueue')}
            emptyLabel={t('dashboard.attention.noPackagingQueue')}
            onPress={() => router.push('/tasks?stage=queue')}
          />
        </Card>
      </View>

      <View className="gap-2">
        <SectionLabel>{t('mobile.home.overview')}</SectionLabel>
        <MetricGrid>
          <MetricCard
            label={t('dashboard.metric.packagingQueue')}
            value={formatNumber(packagingQueue)}
            tooltip={t('dashboard.metricHints.packagingQueue')}
            icon={ListChecks}
            tone="primary"
            onPress={() => router.push('/tasks?stage=queue')}
          />
          <MetricCard
            label={t('dashboard.metric.inProgress')}
            value={formatNumber(data?.packagingItems ?? 0)}
            tooltip={t('dashboard.metricHints.packagingInProgress')}
            icon={PackageCheck}
            tone="warning"
            onPress={() => router.push('/tasks?stage=packaging')}
          />
          <MetricCard
            label={t('dashboard.metric.packagedToday')}
            value={formatNumber(data?.doneToday ?? 0)}
            tooltip={t('dashboard.metricHints.packagedToday')}
            icon={CheckCircle2}
            tone="success"
          />
          {canDispatch ? (
            <MetricCard
              label={t('nav.dispatch')}
              value={formatNumber(ready.data?.dispatch ?? 0)}
              tooltip={t('tasks.dispatchPage.description')}
              icon={PackageOpen}
              onPress={() => router.push('/dispatch')}
            />
          ) : null}
          {canAccessWarehouse ? (
            <MetricCard
              label={t('dashboard.metric.warehousePending')}
              value={formatNumber(pendingStorageCount)}
              tooltip={t('dashboard.metricHints.warehousePending')}
              icon={Archive}
              onPress={() => router.push('/warehouse')}
            />
          ) : null}
          <MetricCard
            label={t('dashboard.metric.totalDone')}
            value={formatNumber(data?.doneItems ?? 0)}
            tooltip={t('dashboard.metricHints.totalDone')}
            icon={CheckCircle2}
            onPress={() => router.push('/my-work')}
          />
        </MetricGrid>
      </View>

      <MyStatsSection />
    </View>
  );
}
