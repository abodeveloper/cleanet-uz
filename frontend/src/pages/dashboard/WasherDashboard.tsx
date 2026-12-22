import {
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
  WorkTodayCard,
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
      />
      <WorkTodayCard />
      {/* Rag'bat va qayta yuvish — bir qatorli xulosa; batafsil «Natijalarim» da. */}
      <MyTodayCard />

      <div className="grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4">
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
