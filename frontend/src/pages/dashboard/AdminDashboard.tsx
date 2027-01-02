import { CircleCheck, Coins, Droplets, HandCoins, Plus, ShoppingBag, TrendingUp, Users, Wallet } from 'lucide-react';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { HOME_CARDS, HomeCard } from '@/components/common/HomeCard';
import { IncentiveDashboardSummary } from '@/components/incentives/IncentiveDashboardSummary';
import { ReadinessCard } from '@/components/readiness/ReadinessCard';
import { useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { formatMoney } from '@/lib/utils';
import { useDebtorsSummary } from '@/modules/customers';
import { useMoneyPlaces } from '@/modules/money';
import { usePendingHandovers } from '@/modules/payments';
import { readinessHref, useReadiness } from '@/modules/readiness';
import { useDashboardStats } from '@/modules/reports';
import { lowerFirst } from '@/modules/text/join-text';
import { useAuthStore } from '@/stores/auth-store';
import { DashboardHero } from './_components';
import { HomeSection } from './_components/HomeSection';
import { NoNumbersYet } from './_components/NoNumbersYet';
import { TodoList } from './_components/TodoList';
import { waitingRows } from './office-todo';
import { useOfficeTodo } from './use-office-todo';

/** Naqd turadigan joylar: karta va bank «kassadagi pul» emas. */
const CASH = new Set(['cash_drawer', 'owner_cash']);

/**
 * Rahbarning bosh sahifasi (maket `2026-12-27-bosh-sahifalar-rahbar-*`): eng muhim
 * ish, bugungi pul, hal qilinadigan ishlar, bugungi ish. «Ishga tayyorlik» faqat
 * ishni to'xtatib turgan narsa bo'lsa tepada — aks holda bugungi pul telefonda
 * uchinchi ekranga tushib ketardi.
 */
export function AdminDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const { rows, clear, loading } = useOfficeTodo(true);
  const statsQ = useDashboardStats(true);
  const stats = statsQ.data;
  const readinessQ = useReadiness(true);
  const readiness = readinessQ.data;
  const blockers = readiness?.items.filter((i) => !i.done && i.level === 'blocker') ?? [];
  // Hali birorta buyurtma yo'q: nol kartalar emas, bitta gap.
  const fresh = stats?.totalOrders === 0;
  const waiting = loading || statsQ.isLoading || readinessQ.isLoading;

  const hello = t('dashboard.welcome.title', { name: user?.fullName?.split(' ')[0] ?? '' });
  const urgent = waitingRows(rows);
  const first = urgent[0];
  const newOrder = { to: '/orders/new', label: t('dashboard.actions.newOrder'), icon: Plus };
  const hero = waiting
    ? { title: hello, cta: newOrder }
    : blockers.length
      ? {
          title: t('roleHome.setup', { count: blockers.length }),
          subtitle: blockers.map((b) => t(`readiness.items.${b.key}.title`)).join(', '),
          cta: { to: readinessHref(blockers[0]), label: t('readiness.actions.open') },
          secondaryCta: fresh ? undefined : newOrder,
        }
      : first
        ? {
            title: t('roleHome.waiting', { count: urgent.length }),
            subtitle: t('roleHome.mostImportant', { title: lowerFirst(first.hero ?? first.title) }),
            cta: { to: first.to, label: first.action, icon: first.icon },
            secondaryCta: newOrder,
          }
        : {
            // Boshqalar hal qilayotgan ish bor — «Hammasi joyida» deyilmaydi.
            title: t(fresh ? 'roleHome.firstOrder' : rows.length ? 'roleHome.calmForYou' : 'roleHome.calm'),
            subtitle: fresh ? t('roleHome.empty.text') : (rows[0]?.title ?? t('roleHome.calmHint')),
            cta: newOrder,
          };
  return (
    <div className="space-y-6">
      <DashboardHero help={<StaffGuideButton now={{ owner: blockers.length ? 'setup' : 'start' }} money hero />} scene="heroOwner" eyebrow={waiting ? undefined : hello} sideBySide {...hero} />
      {blockers.length ? <ReadinessCard /> : null}
      {fresh ? (
        blockers.length ? <NoNumbersYet text={t('roleHome.empty.text')} /> : null
      ) : (
        <MoneyCards revenue={stats?.todayRevenue} before={stats?.yesterday?.todayRevenue} />
      )}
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
        <HomeSection title={t('roleHome.todayWork')} link={{ to: '/orders', label: t('nav.orders') }}>
          <div className={HOME_CARDS}>
            <HomeCard
              label={t('dashboard.metric.ordersInProgress')}
              value={stats?.pendingOrders}
              note={
                stats?.pendingOnSite
                  ? `${t('fulfillmentMode.workshop')} ${stats.pendingWorkshop ?? 0}, ${lowerFirst(t('fulfillmentMode.on_site'))} ${stats.pendingOnSite}`
                  : t('roleHome.card.newToday', { count: stats?.todayOrders ?? 0 })
              }
              icon={ShoppingBag}
              tone={stats?.pendingOrders ? 'blue' : 'none'}
              to="/orders"
            />
            <HomeCard
              label={t('roleHome.card.washed')}
              value={stats ? (stats.todayWashed ?? 0) : undefined}
              note={t('roleHome.card.yesterday', { value: stats?.yesterday?.washed ?? 0 })}
              icon={Droplets}
              tone={stats?.todayWashed ? 'green' : 'none'}
              to="/workshop/overview"
            />
            <HomeCard
              label={t('dashboard.metric.completedToday')}
              value={stats?.todayCompleted}
              note={t('roleHome.card.yesterday', { value: stats?.yesterday?.completed ?? 0 })}
              icon={CircleCheck}
              tone={stats?.todayCompleted ? 'green' : 'none'}
              to="/orders?stage=closed"
            />
            <HomeCard
              label={t('roleHome.card.newCustomers')}
              value={stats?.todayNewCustomers}
              note={t('roleHome.card.customersTotal', { count: formatNumber(stats?.totalCustomers ?? 0) })}
              icon={Users}
              tone={stats?.todayNewCustomers ? 'green' : 'none'}
              to="/customers"
            />
          </div>
        </HomeSection>
      )}
      {blockers.length ? null : <ReadinessCard />}
      {/* Rag'bat — kuzatuv, ish emas: shuning uchun oxirida, ixcham. */}
      <IncentiveDashboardSummary />
    </div>
  );
}

function MoneyCards({ revenue, before }: { revenue: string | undefined; before: string | undefined }) {
  const { t } = useTranslation();
  const places = useMoneyPlaces().data?.filter((p) => CASH.has(p.kind) && p.balance !== null);
  const handovers = usePendingHandovers().data;
  const debtors = useDebtorsSummary().data;
  const cash = places?.reduce((n, p) => n + Number(p.balance), 0);
  const noOpening = places?.some((p) => p.openingConfirmed === false);
  const held = handovers?.reduce((n, p) => n + Number(p.amount), 0);
  const holders = new Set(handovers?.map((p) => p.collectedBy?.id ?? p.id)).size;
  return (
    <HomeSection title={t('roleHome.todayMoney')} link={{ to: '/finance/cashboxes', label: t('nav.cashboxes') }}>
      <div className={HOME_CARDS}>
        <HomeCard
          label={t('dashboard.metric.todayIncome')}
          value={revenue && formatMoney(revenue)}
          note={t('roleHome.card.yesterday', { value: formatMoney(before ?? 0) })}
          icon={TrendingUp}
          tone={Number(revenue) ? 'green' : 'none'}
          to="/finance/income"
        />
        <HomeCard
          label={t('roleHome.card.cash')}
          value={cash === undefined ? undefined : formatMoney(cash)}
          note={noOpening ? t('roleHome.card.noOpening') : t('roleHome.card.places', { count: places?.length ?? 0 })}
          icon={Wallet}
          tone={noOpening ? 'amber' : cash ? 'blue' : 'none'}
          noteTone={noOpening ? 'amber' : 'none'}
          to="/finance/cashboxes"
        />
        <HomeCard
          label={t('roleHome.card.held')}
          value={held === undefined ? undefined : formatMoney(held)}
          note={held ? t('roleHome.card.heldBy', { count: holders }) : t('roleHome.card.heldNone')}
          icon={HandCoins}
          tone={held ? 'amber' : 'none'}
          noteTone={held ? 'amber' : 'none'}
          to="/cash-handover"
        />
        <HomeCard
          label={t('roleHome.card.debt')}
          value={debtors && formatMoney(debtors.totalDebt)}
          note={debtors?.debtorCount ? t('roleHome.card.debtors', { count: debtors.debtorCount }) : t('roleHome.card.debtNone')}
          icon={Coins}
          tone={debtors?.overdueCount ? 'red' : debtors?.debtorCount ? 'blue' : 'none'}
          to="/debtors"
        />
      </div>
    </HomeSection>
  );
}
