import {
  ClipboardList,
  ListChecks,
  Droplets,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useTasksSummary } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import {
  DashboardHero,
  MetricCard,
  MyTodayCard,
  MyStatsHeading,
  MyEarningsCards,
} from './_components';

export function WasherDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';

  const tasks = useTasksSummary(true).data;

  return (
    <div className="space-y-6">
      <DashboardHero
        scene="heroWasher"
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.washer.heroSubtitle')}
        icon={Droplets}
        cta={{ to: '/workshop/wash', label: t('dashboard.action.workQueue'), icon: ClipboardList }}
      />
      {/* Rag'bat va qayta yuvish — bir qatorli xulosa; batafsil «Natijalarim» da. */}
      <MyTodayCard />

      <div className="grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t('dashboard.metric.queue')}
          value={tasks?.queuedItems ?? 0}
          hint={t('dashboard.metricHints.queue')}
          icon={ListChecks}
          tone="blue"
          to="/workshop/wash"
        />
        <MetricCard
          label={t('dashboard.metric.inProgress')}
          value={tasks?.washingItems ?? 0}
          hint={t('dashboard.metricHints.inProgress')}
          icon={Droplets}
          tone="teal"
          to="/workshop/wash"
        />
        <MetricCard
          label={t('dashboard.metric.washedToday')}
          value={tasks?.doneToday ?? 0}
          hint={t('dashboard.metricHints.washedToday')}
          icon={CheckCircle2}
          tone="green"
        />
        <MetricCard
          label={t('dashboard.metric.totalDone')}
          value={tasks?.doneItems ?? 0}
          hint={t('dashboard.metricHints.totalDone')}
          icon={Sparkles}
          tone="violet"
        />
      </div>

      {/* Joriy to'lov davridagi ulush, hajm, sifat va taxminiy haq. */}
      <div className="space-y-3">
        <MyStatsHeading />
        <MyEarningsCards />
      </div>
    </div>
  );
}
