import { useRouter } from 'expo-router';
import {
  Banknote,
  CheckCircle2,
  ClipboardList,
  Loader,
  Route,
  Truck,
  WashingMachine,
} from 'lucide-react-native';
import { View } from 'react-native';
import { useTasksSummary } from '@/modules/orders';
import {
  Card,
  MetricCard,
  MetricGrid,
  SkeletonMetrics,
} from '~/components/ui';
import { AttentionRow } from '~/features/dashboard/AttentionRow';
import { SectionLabel } from '~/features/dashboard/HeroActionCard';
import { TasksHero } from '~/features/dashboard/TasksHero';
import { useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';
import { MyTodayCard } from '~/features/dashboard/MyTodayCard';

/** Joyida yuvuvchi — bosqichlar bo'yicha navbat va topshirilmagan naqd. */
export function OnSiteWasherDashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const summary = useTasksSummary(true);

  if (summary.isLoading) return <SkeletonMetrics count={4} />;

  const stages = summary.data?.onSiteStages;
  const pendingCashCount = summary.data?.pendingCashCount ?? 0;
  const pendingCashAmount = summary.data?.pendingCashAmount ?? '0';

  return (
    <View className="gap-5">
      <TasksHero
        subtitle={t('dashboard.onSite.heroSubtitle')}
        icon={WashingMachine}
        actionKey="dashboard.action.myTasks"
      />
      {/* Rag'bat rejasi / maqsadi — faol qoida bo'lmasa chizilmaydi. */}
      <MyTodayCard />

      {pendingCashCount > 0 ? (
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
          </Card>
        </View>
      ) : null}

      <View className="gap-2">
        <SectionLabel>{t('mobile.home.overview')}</SectionLabel>
        <MetricGrid>
          <MetricCard
            label={t('tasks.onSite.stages.pool')}
            value={formatNumber(stages?.pool ?? 0)}
            tooltip={t('dashboard.metricHints.onSitePool')}
            icon={ClipboardList}
            tone="primary"
            onPress={() => router.push('/tasks?stage=pool')}
          />
          <MetricCard
            label={t('tasks.onSite.stages.assigned')}
            value={formatNumber(stages?.assigned ?? 0)}
            tooltip={t('dashboard.metricHints.onSiteAssigned')}
            icon={Route}
            tone="primary"
            onPress={() => router.push('/tasks?stage=assigned')}
          />
          <MetricCard
            label={t('tasks.onSite.stages.en_route')}
            value={formatNumber(stages?.en_route ?? 0)}
            tooltip={t('dashboard.metricHints.onSiteEnRoute')}
            icon={Truck}
            onPress={() => router.push('/tasks?stage=en_route')}
          />
          <MetricCard
            label={t('tasks.onSite.stages.working')}
            value={formatNumber(stages?.working ?? 0)}
            tooltip={t('dashboard.metricHints.onSiteWorking')}
            icon={Loader}
            tone="warning"
            onPress={() => router.push('/tasks?stage=working')}
          />
          <MetricCard
            label={t('tasks.onSite.stages.done')}
            value={formatNumber(stages?.done ?? 0)}
            tooltip={t('dashboard.metricHints.onSiteDone')}
            icon={CheckCircle2}
            tone="success"
            onPress={() => router.push('/tasks?stage=done')}
          />
        </MetricGrid>
      </View>
    </View>
  );
}
