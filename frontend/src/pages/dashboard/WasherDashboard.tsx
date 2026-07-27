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
import { DashboardHero, MetricCard, MyEarningsCards, SectionHeading } from './_components';
import { MyReportsLink } from '@/pages/MyReportsPage';

export function WasherDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';

  const tasks = useTasksSummary(true).data;

  return (
    <div className="space-y-6">
      <DashboardHero
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.washer.heroSubtitle')}
        icon={Droplets}
        cta={{ to: '/tasks', label: t('dashboard.action.workQueue'), icon: ClipboardList }}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t('dashboard.metric.queue')}
          value={tasks?.queuedItems ?? 0}
          icon={ListChecks}
          tone="blue"
          to="/tasks"
        />
        <MetricCard
          label={t('dashboard.metric.inProgress')}
          value={tasks?.washingItems ?? 0}
          icon={Droplets}
          tone="teal"
          to="/tasks"
        />
        <MetricCard
          label={t('dashboard.metric.washedToday')}
          value={tasks?.doneToday ?? 0}
          icon={CheckCircle2}
          tone="green"
        />
        <MetricCard
          label={t('dashboard.metric.totalDone')}
          value={tasks?.doneItems ?? 0}
          icon={Sparkles}
          tone="violet"
        />
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.myStats.title')}</SectionHeading>
        <MyEarningsCards />
        <MyReportsLink />
      </div>
    </div>
  );
}
