import {
  Banknote,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Route,
  Truck,
  WashingMachine,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useTasksSummary } from '@/modules/orders';
import { useAuthStore } from '@/stores/auth-store';
import { formatMoney } from '@/lib/utils';
import {
  AttentionCard,
  DashboardHero,
  MetricCard,
  MyEarningsCards,
  SectionHeading,
} from './_components';
import { MyReportsLink } from '@/pages/MyReportsPage';

export function OnSiteWasherDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const tasks = useTasksSummary(true).data;
  const stages = tasks?.onSiteStages;
  const name = user?.fullName?.split(' ')[0] ?? '';
  const pendingCash = Number(tasks?.pendingCashCount ?? 0);
  const pendingCashAmount = tasks?.pendingCashAmount ?? '0';

  return (
    <div className="space-y-6">
      <DashboardHero
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.onSite.heroSubtitle')}
        icon={WashingMachine}
        cta={{
          to: '/tasks',
          label: t('dashboard.action.myTasks'),
          icon: ClipboardList,
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label={t('tasks.onSite.stages.pool')}
          value={stages?.pool ?? 0}
          icon={ClipboardList}
          tone="blue"
          to="/tasks?stage=pool"
        />
        <MetricCard
          label={t('tasks.onSite.stages.assigned')}
          value={stages?.assigned ?? 0}
          icon={Route}
          tone="teal"
          to="/tasks?stage=assigned"
        />
        <MetricCard
          label={t('tasks.onSite.stages.en_route')}
          value={stages?.en_route ?? 0}
          icon={Truck}
          tone="violet"
          to="/tasks?stage=en_route"
        />
        <MetricCard
          label={t('tasks.onSite.stages.working')}
          value={stages?.working ?? 0}
          icon={Loader2}
          tone="amber"
          to="/tasks?stage=working"
        />
        <MetricCard
          label={t('tasks.onSite.stages.done')}
          value={stages?.done ?? 0}
          icon={CheckCircle2}
          tone="green"
          to="/tasks?stage=done"
        />
      </div>
      {pendingCash > 0 && (
        <div className="space-y-3">
          <SectionHeading>{t('dashboard.section.attention')}</SectionHeading>
          <AttentionCard
            icon={Banknote}
            label={t('dashboard.attention.pendingHandover')}
            value={`${pendingCash} · ${formatMoney(pendingCashAmount)}`}
            tone="amber"
            to="/my-cash"
          />
        </div>
      )}
      <div className="space-y-3">
        <SectionHeading>{t('dashboard.myStats.title')}</SectionHeading>
        <MyEarningsCards />
        <MyReportsLink />
      </div>
    </div>
  );
}
