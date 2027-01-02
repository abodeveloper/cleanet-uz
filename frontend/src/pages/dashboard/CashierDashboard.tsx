import { PayReceiptTodo } from './_components/PayReceiptTodo';
import { Banknote, CalendarClock, Coins, House, LockKeyhole, ReceiptText, TrendingUp, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useNow } from '@/hooks/useNow';
import { businessDayKey } from '@/lib/format-date';
import { cn, formatMoney } from '@/lib/utils';
import { useDebtorsSummary } from '@/modules/customers';
import { useExpenseSummary } from '@/modules/expenses';
import { moneyPlaceLabel } from '@/modules/money';
import { daysPast } from '@/modules/orders/utils/days-past';
import { usePendingHandovers } from '@/modules/payments';
import { usePayday } from '@/modules/payroll/hooks';
import { useCashClose } from '@/modules/reports';
import { useAuthStore } from '@/stores/auth-store';
import { DashboardHero, MyPayLine } from './_components';
import { HOME_LIST, HomeSection } from './_components/HomeSection';
import { TodoList, type TodoRow } from './_components/TodoList';
import { handoversByPerson } from './handovers-by-person';

/**
 * Kassirning bosh sahifasi (maket `2026-12-27-bosh-sahifalar-kassir-*`): avval kimdan
 * pul olishi, keyin bugungi kassa va kunni yopish, keyin qolgan pul ishlari.
 * Korxona foydasi bu yerda ATAYLAB yo'q (`docs/agents/payroll/README.md`). Naqd va
 * Click sonlari faqat BUGUNNIKI: ilgari boshidan beri yig'ilgani yozilmasdan turardi.
 */
export function CashierDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const handovers = usePendingHandovers().data;
  const cash = useCashClose(businessDayKey(useNow())).data;
  const people = handoversByPerson(handovers ?? []);
  const total = people.reduce((n, p) => n + p.amount, 0);
  const closed = Boolean(cash?.record?.isClosed);

  const hello = t('dashboard.welcome.title', { name: user?.fullName?.split(' ')[0] ?? '' });
  const income = { to: '/finance/income', label: t('nav.income'), icon: TrendingUp };
  const closeHref = `/finance/cash-close${cash ? `?placeId=${cash.place.id}` : ''}`;
  const hero = !handovers || !cash
    ? { title: hello }
    : people.length
      ? {
          title: t('roleHome.cashier.waiting', { amount: formatMoney(total) }),
          subtitle: t('roleHome.cashier.holders', {
            names: people.slice(0, 3).map((p) => p.name ?? t('roleHome.cashier.someone')).join(', '),
          }),
          cta: { to: '/cash-handover', label: t('roleHome.cashier.receive'), icon: Banknote },
          secondaryCta: income,
        }
      : closed
        ? { title: t('roleHome.cashier.closed'), subtitle: t('roleHome.cashier.closedHint'), cta: income }
        : {
            title: t('roleHome.cashier.toClose'),
            subtitle: t('roleHome.cashier.toCloseHint'),
            cta: cash.canClose ? { to: closeHref, label: t('cashboxes.today.close'), icon: LockKeyhole } : undefined,
            secondaryCta: income,
          };
  return (
    <div className="space-y-6">
      <DashboardHero help={<StaffGuideButton now={{ cashier: 'receive' }} money hero />} scene="heroCashier" eyebrow={hero.title === hello ? undefined : hello} sideBySide {...hero} />
      {people.length ? (
        <HomeSection
          title={t('roleHome.cashier.title')}
          hint={t('roleHome.cashier.count', { count: people.length, amount: formatMoney(total) })}
        >
          <TodoList
            rows={people.map((p): TodoRow => {
              const days = daysPast(p.oldest);
              return {
                key: p.id,
                icon: p.role === 'on_site_washer' ? House : Truck,
                tone: 'amber',
                title: p.role
                  ? `${p.name ?? t('roleHome.cashier.someone')} (${t(`roles.${p.role}`).toLowerCase()})`
                  : (p.name ?? t('roleHome.cashier.someone')),
                text: days
                  ? t('roleHome.cashier.paymentsOld', { count: p.count, days })
                  : t('roleHome.cashier.payments', { count: p.count }),
                amount: formatMoney(p.amount),
                to: '/cash-handover',
                action: t('roleHome.cashier.receive'),
              };
            })}
          />
        </HomeSection>
      ) : null}
      <PayReceiptTodo />
      {cash ? <TodayCash cash={cash} closed={closed} closeHref={closeHref} heroCloses={!people.length} /> : null}
      <OtherMoney />
      <MyPayLine />
    </div>
  );
}

type Cash = NonNullable<ReturnType<typeof useCashClose>['data']>;

/** «Bugungi kassa»: kunlik yopish sahifasidagi hisobning o'zi, bitta javobdan. */
function TodayCash({
  cash,
  closed,
  closeHref,
  heroCloses,
}: {
  cash: Cash;
  closed: boolean;
  closeHref: string;
  /** Asosiy kartada «Kunni yopish» turibdi — ikkinchisi kerak emas. */
  heroCloses: boolean;
}) {
  const { t } = useTranslation();
  const place = moneyPlaceLabel(cash.place);
  const opening = Number(cash.openingBalance);
  const cashIn = Number(cash.cashIn);
  const expected = Number(cash.netCashExpected);
  // Qolgan hammasi (chiqim, ish haqi, qaytarish, o'tkazma) bitta ishorali son:
  // to'rttasi birga har doim yuqoridagi summani beradi.
  const other = expected - opening - cashIn;
  const facts = [
    { key: 'opening', value: opening },
    { key: 'in', value: cashIn, tone: cashIn ? 'text-primary' : '' },
    { key: 'other', value: other, tone: other < 0 ? 'text-red-700 dark:text-red-400' : '' },
    { key: 'click', value: Number(cash.incomeByMethod.click) },
    ...(Number(cash.incomeByMethod.rahmat ?? 0) > 0
      ? [{ key: 'rahmat', value: Number(cash.incomeByMethod.rahmat) }]
      : []),
  ];
  return (
    <HomeSection
      title={t('cashboxes.today.title')}
      hint={t(place.key, place.params)}
      link={{ to: '/finance/cashboxes', label: t('nav.cashboxes') }}
    >
      <div className={HOME_LIST}>
        <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">{t(closed ? 'roleHome.cashier.counted' : 'roleHome.cashier.expected')}</p>
            <p className="text-[26px] font-bold leading-tight tracking-tight tabular-nums sm:text-3xl">
              {formatMoney(closed ? Number(cash.record?.countedCash ?? 0) : expected)}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {t(closed ? 'cashboxes.today.closed' : cash.canClose ? 'cashboxes.today.notClosed' : 'cashboxes.today.notClosedWatch')}
            </p>
          </div>
          {closed || !heroCloses || !cash.canClose ? (
            <Button asChild variant="outline" className="h-11 sm:px-6">
              <Link to={closeHref}>
                <LockKeyhole aria-hidden />
                {t(!closed && cash.canClose ? 'cashboxes.today.close' : 'cashboxes.today.open')}
              </Link>
            </Button>
          ) : null}
        </div>
        <dl className="divide-y divide-divider border-t border-divider sm:grid sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {facts.map((f) => (
            <div key={f.key} className="flex items-baseline justify-between gap-3 px-4 py-2.5 sm:block sm:px-5 sm:py-3">
              <dt className="text-[13px] text-muted-foreground">{t(`roleHome.cashier.fact.${f.key}`)}</dt>
              <dd className={cn('font-bold tabular-nums', f.tone)}>{formatMoney(f.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </HomeSection>
  );
}

/** Pul bo'yicha qolgan ishlar — qarz ham shu yerda, bir marta. */
function OtherMoney() {
  const { t } = useTranslation();
  const payday = usePayday().data;
  const expenses = useExpenseSummary().data;
  const debtors = useDebtorsSummary().data;
  const K = 'roleHome.todo';
  const due = payday ? payday.overdueCount + payday.dueCount : 0;
  const rows: TodoRow[] = [];
  if (payday && due)
    rows.push({
      key: 'payday',
      icon: CalendarClock,
      tone: payday.overdueCount ? 'red' : 'amber',
      title: t(payday.overdueCount ? `${K}.payday.title` : 'roleHome.cashier.paydayToday', {
        count: payday.overdueCount || payday.dueCount,
      }),
      text: payday.overdueCount
        ? t(`${K}.payday.text`, { amount: formatMoney(payday.overdueTotal) })
        : t(`${K}.sum`, { amount: formatMoney(payday.total) }),
      to: '/payroll/payday',
      action: t('nav.payday'),
    });
  if (expenses?.pendingCount)
    rows.push({
      key: 'expenses',
      icon: ReceiptText,
      tone: 'amber',
      title: t(`${K}.expenses.title`, { count: expenses.pendingCount }),
      text: t(`${K}.sum`, { amount: formatMoney(expenses.pendingAmount) }),
      to: '/finance/expenses',
      action: t('nav.expenses'),
    });
  if (debtors?.debtorCount)
    rows.push({
      key: 'debtors',
      icon: Coins,
      tone: debtors.overdueCount ? 'red' : 'none',
      title: t('roleHome.cashier.debtors', { count: debtors.debtorCount }),
      text: debtors.overdueCount
        ? t('roleHome.cashier.debtLate', {
            amount: formatMoney(debtors.totalDebt),
            count: debtors.overdueCount,
            late: formatMoney(debtors.overdueAmount),
          })
        : t(`${K}.sum`, { amount: formatMoney(debtors.totalDebt) }),
      to: '/debtors',
      action: t('nav.debtors'),
    });
  if (!payday || !expenses || !debtors) return null;
  return (
    <HomeSection title={t('roleHome.cashier.other')}>
      <TodoList rows={rows} clear={rows.length ? null : t('roleHome.cashier.otherNone')} />
    </HomeSection>
  );
}
