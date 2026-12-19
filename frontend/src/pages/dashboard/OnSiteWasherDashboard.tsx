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
  SectionHeading,
  MyTodayCard,
} from './_components';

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
        scene="heroOnSite"
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.onSite.heroSubtitle')}
        icon={WashingMachine}
        cta={{
          to: '/tasks',
          label: t('dashboard.action.myTasks'),
          icon: ClipboardList,
        }}
      />
      {/* Rag'bat va qayta yuvish — bir qatorli xulosa; batafsil «Natijalarim» da. */}
      <MyTodayCard />
      <div className="grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label={t('tasks.onSite.stages.pool')}
          value={stages?.pool ?? 0}
          hint={t('dashboard.metricHints.onSitePool')}
          icon={ClipboardList}
          tone="blue"
          to="/tasks?stage=pool"
        />
        <MetricCard
          label={t('tasks.onSite.stages.assigned')}
          value={stages?.assigned ?? 0}
          hint={t('dashboard.metricHints.onSiteAssigned')}
          icon={Route}
          tone="teal"
          to="/tasks?stage=assigned"
        />
        <MetricCard
          label={t('tasks.onSite.stages.en_route')}
          value={stages?.en_route ?? 0}
          hint={t('dashboard.metricHints.onSiteEnRoute')}
          icon={Truck}
          tone="violet"
          to="/tasks?stage=en_route"
        />
        <MetricCard
          label={t('tasks.onSite.stages.working')}
          value={stages?.working ?? 0}
          hint={t('dashboard.metricHints.onSiteWorking')}
          icon={Loader2}
          tone="amber"
          to="/tasks?stage=working"
        />
        <MetricCard
          label={t('tasks.onSite.stages.done')}
          value={stages?.done ?? 0}
          hint={t('dashboard.metricHints.onSiteDone')}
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
            count={pendingCash}
            amount={formatMoney(pendingCashAmount)}
            hint={t('dashboard.attentionHints.pendingCashHandover')}
            tone="amber"
            to="/my-cash"
          />
        </div>
      )}
    </div>
  );
}
