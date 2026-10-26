import { useRouter } from 'expo-router';
import {
  CheckCircle2,
  Droplets,
  ListChecks,
  Sparkles,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useTasksSummary } from '@/modules/orders';
import { MetricCard, MetricGrid, SkeletonMetrics } from '~/components/ui';
import { SectionLabel } from '~/features/dashboard/HeroActionCard';
import { TasksHero } from '~/features/dashboard/TasksHero';
import { MyTodayCard } from '~/features/dashboard/MyTodayCard';
import { MyStatsSection } from '~/features/dashboard/MyStatsSection';
import { useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';

/** Yuvuvchi — navbat, jarayondagi va bugungi natija. */
export function WasherDashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const summary = useTasksSummary(true);

  if (summary.isLoading) return <SkeletonMetrics count={4} />;

  const data = summary.data;

  return (
    <View className="gap-5">
      <TasksHero
        subtitle={t('dashboard.washer.heroSubtitle')}
        icon={Droplets}
        actionKey="dashboard.action.workQueue"
      />

      {/* Bugungi rag'bat rejasi — faol qoida bo'lmasa chizilmaydi. */}
      <MyTodayCard />

      <View className="gap-2">
        <SectionLabel>{t('mobile.home.overview')}</SectionLabel>
        <MetricGrid>
          <MetricCard
            label={t('dashboard.metric.queue')}
            value={formatNumber(data?.queuedItems ?? 0)}
            tooltip={t('dashboard.metricHints.queue')}
            icon={ListChecks}
            tone="primary"
            onPress={() => router.push('/tasks?stage=queued')}
          />
          <MetricCard
            label={t('dashboard.metric.inProgress')}
            value={formatNumber(data?.washingItems ?? 0)}
            tooltip={t('dashboard.metricHints.inProgress')}
            icon={Droplets}
            tone="warning"
            onPress={() => router.push('/tasks?stage=washing')}
          />
          <MetricCard
            label={t('dashboard.metric.washedToday')}
            value={formatNumber(data?.doneToday ?? 0)}
            tooltip={t('dashboard.metricHints.washedToday')}
            icon={CheckCircle2}
            tone="success"
          />
          <MetricCard
            label={t('dashboard.metric.totalDone')}
            value={formatNumber(data?.doneItems ?? 0)}
            tooltip={t('dashboard.metricHints.totalDone')}
            icon={Sparkles}
            onPress={() => router.push('/my-work')}
          />
        </MetricGrid>
      </View>

      <MyStatsSection />
    </View>
  );
}
