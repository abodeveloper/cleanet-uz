import { Banknote, CheckCircle2, MapPin, Navigation, TriangleAlert, Truck } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useTasksSummary, useDeliveryUrgencyCounts } from '@/modules/orders';
import { useDriverRoute } from '@/modules/orders/hooks/useDriverRoute';
import { driverRemainingStops, driverTodayKeys } from '@/modules/orders/utils/driver-now';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  DashboardHero,
  MetricCard,
  AttentionCard,
  SectionHeading,
  MyStatsHeading,
  MyEarningsCards,
  MyTodayCard,
} from './_components';

/**
 * Haydovchining Bosh sahifasi — «kunim qanday o'tyapti?». «Hozir» ekranini
 * TAKRORLAMAYDI: ish ro'yxati u yerda. Bu yerda holat jumlasi va «Ishga
 * o'tish», bugun bajarilgani, haqi, qo'ldagi pul va faqat HAQIQIY muammo.
 * Ilgari 13 ta karta turardi (olib kelish 5/5, uch xil shoshilinchlik …),
 * deyarli hammasi nol va «Hozir» dagi raqamlar bilan mos kelmasdi.
 */
export function DriverDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';

  const tasks = useTasksSummary(true).data;
  const duty = useMyDuty().data;
  const route = useDriverRoute().data;
  const assignedUrgency = useDeliveryUrgencyCounts({ phase: 'delivery', stage: 'assigned' }, true).data;

  const active = tasks?.activeStop ?? null;
  const left = driverRemainingStops(
    driverTodayKeys(route).filter((k) => k !== 'workshop'),
    Boolean(active),
  );
  const status = !isDutyActive(duty)
    ? t('dashboard.driver.statusOff')
    : active
      ? t(
          active.leg === 'delivery'
            ? 'dashboard.driver.statusActiveDelivery'
            : 'dashboard.driver.statusActivePickup',
          { number: active.orderNumber },
        )
      : left > 0
        ? t('dashboard.driver.statusLeft', { count: left })
        : t('dashboard.driver.statusDone');

  const pendingCashCount = tasks?.pendingCashCount ?? 0;
  const overdueMine = assignedUrgency?.overdue ?? 0;
  const overnight = duty?.vanOrders.filter((o) => o.overnight) ?? [];

  return (
    <div className="space-y-6">
      <DashboardHero
        scene="heroDriver"
        title={t('dashboard.welcome.title', { name })}
        subtitle={status}
        icon={Truck}
        cta={{ to: '/tasks', label: t('dashboard.driver.goToWork'), icon: Navigation }}
      />
      <MyTodayCard />

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <MetricCard
          label={t('dashboard.driver.doneToday')}
          value={duty?.doneToday ?? 0}
          hint={t('dashboard.driver.doneTodayHint')}
          icon={CheckCircle2}
          tone="green"
          to="/my-work"
        />
        <MetricCard
          label={t('dashboard.driver.leftToday')}
          value={left}
          hint={t('dashboard.driver.leftTodayHint')}
          icon={MapPin}
          tone="blue"
          to="/tasks"
        />
      </div>

      <div className="space-y-3">
        <MyStatsHeading />
        <MyEarningsCards />
      </div>

      {/* Faqat bor muammo — «Hammasi jadval bo'yicha» kartalari shovqin edi. */}
      {pendingCashCount > 0 || overdueMine > 0 || overnight.length > 0 ? (
        <div className="space-y-3">
          <SectionHeading>{t('dashboard.section.attention')}</SectionHeading>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pendingCashCount > 0 ? (
              <AttentionCard
                icon={Banknote}
                label={t('dashboard.attention.pendingCashHandover')}
                count={pendingCashCount}
                amount={formatMoney(tasks?.pendingCashAmount ?? '0')}
                hint={t('dashboard.attentionHints.pendingCashHandover')}
                to="/my-cash"
                tone="amber"
                emptyLabel={t('dashboard.attention.noPendingCash')}
              />
            ) : null}
            {overdueMine > 0 ? (
              <AttentionCard
                icon={TriangleAlert}
                label={t('dashboard.attention.overdueDelivery')}
                count={overdueMine}
                hint={t('dashboard.attentionHints.overdueDelivery')}
                to="/tasks"
                tone="red"
                emptyLabel={t('dashboard.attention.onTrack')}
              />
            ) : null}
            {overnight.length > 0 ? (
              <AttentionCard
                icon={Truck}
                label={t('dispatch.duty.vanOvernight', {
                  count: overnight.length,
                  orders: overnight.map((o) => `№ ${o.orderNumber}`).join(', '),
                })}
                count={overnight.length}
                to="/tasks"
                tone="red"
                emptyLabel=""
              />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
