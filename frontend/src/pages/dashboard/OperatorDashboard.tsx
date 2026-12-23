import { useCompanyAllowedActions } from '@/modules/companies';
import { canCreateOrder } from '@/lib/role-access';
import {
  Phone,
  ShoppingBag,
  PackageCheck,
  Archive,
  Users,
  PhoneCall,
  Truck,
  Clock,
  Sparkles,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { InsightsSummaryCard } from '@/components/insights/InsightsSummaryCard';
import { useDashboardStats } from '@/modules/reports';
import { useOperatorReadyCounts, useWarehouseCounts } from '@/modules/orders';
import { useQualityStats } from '@/modules/follow-ups';
import { useOrderRequestCounts } from '@/modules/order-requests';
import { useTranslation } from '@/i18n';
import {
  DashboardHero,
  MetricCard,
  AttentionCard,
  SectionHeading,
  MyStatsHeading,
  MyPayCard,
  MyPayLine,
  MyLeadsTodayCard,
} from './_components';

export function OperatorDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';
  const allowedActions = useCompanyAllowedActions();
  const operator = user?.role === 'operator';

  const stats = useDashboardStats(true).data;
  const ready = useOperatorReadyCounts().data;
  const warehouse = useWarehouseCounts().data;
  const { data: requestCounts } = useOrderRequestCounts();
  const qualityStats = useQualityStats().data;

  // Qayta qo'ng'iroqlar endi murojaatlarda (vaqti kelgan + yangi).
  const callbacksDue = requestCounts?.due ?? 0;
  const qualityCallsDue =
    (qualityStats?.queue.overdue ?? 0) + (qualityStats?.queue.today ?? 0);

  return (
    <div className="space-y-6">
      <DashboardHero
        scene="heroOperator"
        title={t('dashboard.welcome.title', { name })}
        subtitle={t(
          user?.role === 'manager'
            ? 'dashboard.operator.managerHeroSubtitle'
            : 'dashboard.operator.heroSubtitle',
        )}
        icon={Phone}
        cta={
          canCreateOrder(user?.role, allowedActions)
            ? { to: '/orders/new', label: t('dashboard.actions.newOrder'), icon: Phone }
            : undefined
        }
        secondaryCta={{ to: '/order-requests', label: t('nav.orderRequests'), icon: PhoneCall }}
        aside={
          <div className="rounded-xl bg-white/10 px-6 py-4 text-center ring-1 ring-white/20">
            <p className="text-4xl font-bold tabular-nums">{stats?.todayOrders ?? 0}</p>
            <p className="mt-1 text-xs text-white/80">
              {t('dashboard.operator.todayOrders')}
            </p>
          </div>
        }
      />

      {/* Menejerga biznes tahlili (operatorda o'zi chizilmaydi). */}
      <InsightsSummaryCard />

      {operator ? <MyLeadsTodayCard /> : null}

      <div className="space-y-3">
      {operator ? <SectionHeading>{t('myLeads.company')}</SectionHeading> : null}
      <div className="grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t('dashboard.metric.ordersInProgress')}
          value={stats?.pendingOrders ?? 0}
          hint={t('dashboard.metricHints.ordersInProgress')}
          icon={ShoppingBag}
          tone="blue"
          to="/orders"
        />
        <MetricCard
          label={t('dashboard.metric.readyToSchedule')}
          value={ready?.unscheduled ?? 0}
          hint={t('dashboard.metricHints.readyToSchedule')}
          icon={PackageCheck}
          tone="teal"
          to="/ready-orders"
        />
        <MetricCard
          label={t('dashboard.metric.warehouse')}
          value={warehouse?.total ?? 0}
          hint={t('dashboard.metricHints.warehouse')}
          icon={Archive}
          tone="violet"
          to="/warehouse"
        />
        <MetricCard
          label={t('dashboard.stats.customers')}
          value={stats?.totalCustomers ?? 0}
          hint={t('dashboard.metricHints.customers')}
          icon={Users}
          tone="green"
          to="/customers"
        />
      </div>
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('dashboard.section.attention')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <AttentionCard
            icon={Truck}
            label={t('dashboard.attention.overdueDelivery')}
            count={ready?.urgency.overdue ?? 0}
            hint={t('dashboard.attentionHints.overdueDelivery')}
            to="/ready-orders"
            tone="red"
            emptyLabel={t('dashboard.attention.onTrack')}
          />
          <AttentionCard
            icon={Clock}
            label={t('dashboard.attention.warehouseDue')}
            count={warehouse?.overdue ?? 0}
            hint={t('dashboard.attentionHints.warehouseDue')}
            to="/warehouse"
            tone="amber"
            emptyLabel={t('dashboard.attention.onTrack')}
          />
          <AttentionCard
            icon={PhoneCall}
            label={t('dashboard.attention.callbacksDue')}
            count={callbacksDue}
            hint={t('dashboard.attentionHints.callbacksDue')}
            to="/order-requests"
            tone="amber"
            emptyLabel={t('dashboard.attention.noCallbacks')}
          />
          <AttentionCard
            icon={Sparkles}
            label={t('dashboard.attention.qualityCallsDue')}
            count={qualityCallsDue}
            hint={t('dashboard.attentionHints.qualityCallsDue')}
            to="/follow-ups/quality"
            tone="violet"
            emptyLabel={t('dashboard.attention.noQualityCalls')}
          />
        </div>
      </div>

      {operator ? (
        <MyPayLine />
      ) : (
        <div className="space-y-3">
          <MyStatsHeading />
          <MyPayCard />
        </div>
      )}
    </div>
  );
}
