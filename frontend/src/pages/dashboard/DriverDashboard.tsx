import { Banknote, CalendarDays, Map as MapIcon, Navigation, Package, TriangleAlert } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useNavigationApp } from '@/modules/companies';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { useDeliveryUrgencyCounts, useTasksSummary } from '@/modules/orders';
import { useDriverRoute } from '@/modules/orders/hooks/useDriverRoute';
import { useNextDriverStop } from '@/modules/orders/hooks/useNextDriverStop';
import { driverRemainingStops, driverTodayKeys } from '@/modules/orders/utils/driver-now';
import { describeTimeWindow, orderTimeWindow } from '@/modules/orders/utils/time-window';
import { useAuthStore } from '@/stores/auth-store';
import { DashboardHero } from './_components';
import { HOME_LIST, HomeSection } from './_components/HomeSection';
import { MyResultSection } from './_components/MyResultSection';
import { TodoList, type TodoRow } from './_components/TodoList';
import { customerMapLink } from './customer-map-link';

/**
 * Haydovchining Bosh sahifasi — «kunim qanday o'tyapti?» (maket
 * `2026-12-27-bosh-sahifalar-haydovchi-*`). «Hozir» ekranini TAKRORLAMAYDI: ish
 * ro'yxati va amallar u yerda. Bu yerda keyingi manzil, kunning qancha qismi
 * bajarilgani, faqat HAQIQIY muammo va natija.
 */
export function DriverDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const app = useNavigationApp();
  const tasks = useTasksSummary(true).data;
  const duty = useMyDuty().data;
  const route = useDriverRoute().data;
  const next = useNextDriverStop();
  const late = useDeliveryUrgencyCounts({ phase: 'delivery', stage: 'assigned' }, true).data?.overdue ?? 0;

  const active = tasks?.activeStop ?? null;
  const left = driverRemainingStops(
    driverTodayKeys(route).filter((k) => k !== 'workshop'),
    Boolean(active),
  );
  const done = duty?.doneToday ?? 0;
  const cash = tasks?.pendingCashCount ?? 0;
  const loading = !tasks || !duty || !route;
  const K = 'roleHome.driver';

  const hello = t('dashboard.welcome.title', { name: user?.fullName?.split(' ')[0] ?? '' });
  const work = { to: '/tasks', label: t('dashboard.driver.goToWork'), icon: Navigation };
  const plan = { to: '/tasks/plan', label: t('nav.driverPlan'), icon: CalendarDays };
  const customer = next?.kind === 'customer' ? next : null;
  const mapHref = customer ? customerMapLink(customer.task.customer, app) : null;
  const when = customer ? describeTimeWindow(t, orderTimeWindow(customer.task, customer.phase)) : null;
  const hero = loading
    ? { title: hello, cta: work }
    : !isDutyActive(duty)
      ? { title: t(`${K}.off`), subtitle: left ? t(`${K}.offLeft`, { count: left }) : t(`${K}.offNone`), cta: work, secondaryCta: plan }
      : customer
        ? {
            title: t(customer.active ? `${K}.current` : `${K}.next`, {
              address: customer.task.customer?.address?.trim() || customer.task.customer?.fullName || `№\u00a0${customer.task.orderNumber}`,
            }),
            subtitle: [
              [`№\u00a0${customer.task.orderNumber}`, customer.task.customer?.fullName].filter(Boolean).join(', '),
              t(`${K}.${customer.phase}`),
              when,
            ]
              .filter(Boolean)
              .join('. '),
            cta: work,
            secondaryCta: mapHref ? { href: mapHref, label: t(`${K}.map`), icon: MapIcon } : plan,
          }
        : next?.kind === 'workshop'
          ? { title: t(`${K}.workshop`), subtitle: t(`${K}.workshopHint`, { count: left }), cta: work, secondaryCta: plan }
          : left
            ? { title: t('dashboard.driver.statusLeft', { count: left }), cta: work, secondaryCta: plan }
            : {
                title: t(done ? `${K}.finished` : `${K}.none`),
                subtitle: cash ? t(`${K}.handOver`) : t(`${K}.noneHint`),
                cta: cash ? { to: '/my-cash', label: t('nav.myCashShort'), icon: Banknote } : work,
                secondaryCta: plan,
              };

  const overnight = duty?.vanOrders.filter((o) => o.overnight) ?? [];
  const rows: TodoRow[] = [];
  if (late)
    rows.push({
      key: 'late',
      icon: TriangleAlert,
      tone: 'red',
      title: t(`${K}.late`, { count: late }),
      text: t(`${K}.lateHint`),
      to: '/tasks',
      action: t('nav.driverNow'),
    });
  if (overnight.length)
    rows.push({
      key: 'overnight',
      icon: Package,
      tone: 'red',
      title: t(`${K}.overnight`, { count: overnight.length }),
      text: overnight.map((o) => `№\u00a0${o.orderNumber}`).join(', '),
      to: '/tasks',
      action: t('nav.driverNow'),
    });
  if (cash)
    rows.push({
      key: 'cash',
      icon: Banknote,
      tone: 'amber',
      title: t('roleHome.inHand', { amount: formatMoney(tasks?.pendingCashAmount ?? '0') }),
      text: t('roleHome.inHandCount', { count: cash }),
      to: '/my-cash',
      action: t('nav.myCash'),
    });

  const total = done + left;
  return (
    <div className="space-y-6">
      <DashboardHero scene="heroDriver" eyebrow={loading ? undefined : hello} sideBySide {...hero} />
      {total ? (
        <HomeSection title={t(`${K}.day`)} link={{ to: '/tasks/plan', label: t('nav.driverPlan') }}>
          <div className={`${HOME_LIST} px-4 py-4 sm:px-5`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="font-semibold">{t(`${K}.progress`, { done, total })}</p>
              <p className="text-sm text-muted-foreground">{left ? t(`${K}.left`, { count: left }) : t(`${K}.allDone`)}</p>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className="h-full rounded-full bg-primary" style={{ width: `${(done / total) * 100}%` }} />
            </div>
          </div>
        </HomeSection>
      ) : null}
      {rows.length ? (
        <HomeSection title={t('roleHome.todoTitle')}>
          <TodoList rows={rows} />
        </HomeSection>
      ) : null}
      <MyResultSection kind="driver" />
    </div>
  );
}
