import { PayReceiptTodo } from './_components/PayReceiptTodo';
import { CalendarCheck2, Factory, Plus, ShoppingBag, Truck, Users } from 'lucide-react';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { HOME_CARDS, HomeCard } from '@/components/common/HomeCard';
import { useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { canAccessOperationsBoards, canCreateOrder } from '@/lib/role-access';
import { useCompanyAllowedActions } from '@/modules/companies';
import { todayProgress, useLogisticsOps, useWorkshopOverview } from '@/modules/operations';
import { useDashboardStats } from '@/modules/reports';
import { useAuthStore } from '@/stores/auth-store';
import { DashboardHero, MyPayLine } from './_components';
import { DriversSection, LinesHomeSection } from './_components/FloorSections';
import { HomeSection } from './_components/HomeSection';
import { TodoList } from './_components/TodoList';
import { waitingRows } from './office-todo';
import { useOfficeTodo } from './use-office-todo';

/**
 * Menejerning bosh sahifasi — NAZORAT (maket `2026-12-27-bosh-sahifalar-menejer-*`):
 * tepada eng katta muammo va uni ochadigan tugma, keyin hal qilinadigan ishlar,
 * bugungi to'rt son, tsex va haydovchilar. Ilgari asosiy karta «Murojaatlar»ga
 * chaqirar, qizil va yashil kartalar esa bir-biriga zid turardi.
 */
export function ManagerDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const allowedActions = useCompanyAllowedActions();
  const { rows, clear, loading, attendance } = useOfficeTodo(false);
  const stats = useDashboardStats(true).data;
  const boards = canAccessOperationsBoards(user?.role);
  const workshop = useWorkshopOverview(boards).data;
  const logistics = useLogisticsOps(boards).data;

  const hello = t('dashboard.welcome.title', { name: user?.fullName?.split(' ')[0] ?? '' });
  // Hali birorta buyurtma yo'q: nol kartalar va «hammasi joyida» emas, bitta gap.
  const fresh = stats?.totalOrders === 0 && !rows.length;
  const urgent = waitingRows(rows);
  const first = urgent[0];
  const rest = urgent.length - 1;
  const inShop = workshop?.lines.reduce((n, l) => n + Object.values(l.steps).reduce((a, b) => a + b, 0), 0);
  const signals = workshop?.lines.reduce((n, l) => n + l.signals, 0) ?? 0;
  const day = logistics && todayProgress(logistics);
  const staff = attendance?.enabled ? attendance.summary : null;
  const workshopCta = { to: '/workshop/overview', label: t('roleHome.workshopState'), icon: Factory };
  return (
    <div className="space-y-6">
      <DashboardHero
        scene="heroOwner"
        help={<StaffGuideButton now={{ manager: 'start' }} hero />}
        eyebrow={loading ? undefined : hello}
        title={loading ? hello : first ? first.title : t(fresh ? 'roleHome.noOrders' : rows.length ? 'roleHome.calmForYou' : 'roleHome.calm')}
        subtitle={
          loading
            ? undefined
            : first
              ? [first.text ? `${first.text}.`.replace(/\.\.$/, '.') : '', rest ? t('roleHome.alsoWaiting', { count: rest }) : '']
                  .filter(Boolean)
                  .join(' ')
              : fresh
                ? t('roleHome.empty.manager')
                : (rows[0]?.title ?? t('roleHome.calmHint'))
        }
        sideBySide
        cta={first && !loading ? { to: first.to, label: first.action, icon: first.icon } : loading ? undefined : workshopCta}
        secondaryCta={
          canCreateOrder(user?.role, allowedActions)
            ? { to: '/orders/new', label: t('dashboard.actions.newOrder'), icon: Plus }
            : first || loading
              ? workshopCta
              : { to: '/operations/logistics', label: t('nav.operationsLogistics'), icon: Truck }
        }
      />

      <PayReceiptTodo />
      {rows.length ? (
        <HomeSection
          title={t('roleHome.todoTitle')}
          hint={urgent.length ? t('roleHome.todoCount', { count: urgent.length }) : undefined}
          link={{ to: '/insights', label: t('nav.insights') }}
        >
          <TodoList rows={rows} clear={clear} />
        </HomeSection>
      ) : null}

      {fresh ? null : (
        <HomeSection title={t('roleHome.today')}>
          <div className={HOME_CARDS}>
            <HomeCard
              label={t('nav.operationsWorkshop')}
              value={inShop}
              note={
                signals
                  ? t('roleHome.card.workshopProblems', { count: signals })
                  : t(inShop ? 'roleHome.card.workshopOk' : 'roleHome.card.workshopEmpty')
              }
              icon={Factory}
              tone={signals ? 'red' : inShop ? 'blue' : 'none'}
              noteTone={signals ? 'red' : inShop ? 'green' : 'none'}
              to="/workshop/overview"
            />
            <HomeCard
              label={t('nav.operationsLogistics')}
              value={day && (day.planned ? `${day.done} / ${day.planned}` : day.done)}
              note={
                day && day.planned > day.done
                  ? t('roleHome.card.stopsLeft', { count: day.planned - day.done })
                  : t(day?.planned ? 'roleHome.card.stopsDone' : 'roleHome.card.stopsNone')
              }
              icon={Truck}
              tone={day?.planned ? 'blue' : 'none'}
              to="/operations/logistics"
            />
            <HomeCard
              label={t('roleHome.card.newOrders')}
              value={stats?.todayOrders}
              note={t('roleHome.card.yesterday', { value: stats?.yesterday?.orders ?? 0 })}
              icon={ShoppingBag}
              tone={stats?.todayOrders ? 'green' : 'none'}
              to="/orders"
            />
            {staff ? (
              <HomeCard
                label={t('roleHome.card.staff')}
                value={`${staff.arrived} / ${staff.expected}`}
                note={
                  staff.absent
                    ? t('roleHome.card.staffAbsent', { count: staff.absent })
                    : staff.notYet
                      ? t('roleHome.card.staffNotYet', { count: staff.notYet })
                      : t(staff.expected ? 'roleHome.card.staffAll' : 'roleHome.card.staffDayOff')
                }
                icon={CalendarCheck2}
                tone={staff.absent ? 'amber' : staff.expected ? 'green' : 'none'}
                noteTone={staff.absent ? 'amber' : 'none'}
                to="/attendance"
              />
            ) : (
              // Davomat yuritilmasa kim kelganini bilib bo'lmaydi — o'rniga mijozlar.
              <HomeCard
                label={t('roleHome.card.newCustomers')}
                value={stats?.todayNewCustomers}
                note={t('roleHome.card.customersTotal', { count: formatNumber(stats?.totalCustomers ?? 0) })}
                icon={Users}
                tone={stats?.todayNewCustomers ? 'green' : 'none'}
                to="/customers"
              />
            )}
          </div>
        </HomeSection>
      )}

      {!fresh && workshop?.lines.length ? <LinesHomeSection lines={workshop.lines} /> : null}
      {logistics ? <DriversSection drivers={logistics.drivers} /> : null}
      <MyPayLine />
    </div>
  );
}
