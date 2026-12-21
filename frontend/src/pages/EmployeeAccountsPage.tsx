import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { HandCoins, Wallet, Briefcase, Coins, ChevronRight } from 'lucide-react';
import {
  PageHeader,
  ListToolbar,
  PaginatedListViewControlled,
  TableIndexHead,
  TableIndexCell,
  LoadingState,
} from '@/components/common';
import { Card } from '@/components/ui/card';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  PERIOD_ALL,
  periodColumns,
  sumColumns,
  useEmployeeAccounts,
  type PeriodColumns,
  formatDayKeyRange,
} from '@/modules/payroll';
import { PeriodSwitcher } from '@/components/payroll/PeriodSwitcher';
import { formatMonthYear } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { DEFAULT_PAGE_SIZE } from '@/modules/pagination';
import { formatMoney } from '@/lib/utils';
import { positionToneClass } from '@/lib/role-tone';
import { dictFor, useTranslation, useFormatDate } from '@/i18n';
import { LeftOnLine } from '@/components/users/LeftOnLine';
import { useLabels } from '@/i18n/useLabels';
import { WORKSHOP_POSITION, positionKey } from '@/modules/users';

/** Filtr tartibi — lavozim (`positionKey`): tsex xodimlari bitta guruh. */
const ROLE_ORDER: string[] = [
  WORKSHOP_POSITION,
  'on_site_washer',
  'manager',
  'driver',
  'operator',
  'cashier',
  'company_admin',
];

type BalanceFilter = '' | 'company_owes' | 'worker_owes';

export function EmployeeAccountsPage() {
  const { t } = useTranslation();
  // Lavozim nomi: yuvuvchi/qadoqlovchi — «Tsex xodimi».
  const { positions: roles } = useLabels();
  const { locale, formatDateAbsolute } = useFormatDate();
  const navigate = useNavigate();
  // Davr URL'da (`?month=2026-08` | `all`), bo'sh = joriy oy.
  const [params, setParams] = useSearchParams();
  const monthParam = params.get('month') ?? undefined;
  const { data, isLoading, isFetching } = useEmployeeAccounts(monthParam);
  const period = data?.period ?? null;
  const isAll = period?.month === PERIOD_ALL;
  // Haftalik jadvalda davr — TO'LOV DAVRI (`period.view`), oyda — oy.
  const view = period?.view ?? null;
  const isWeek = view?.kind === 'week';
  const currentKey = view?.current ?? period?.currentMonth;
  const isCurrent = !!period && period.month === currentKey;
  const periodLabel = !period
    ? ''
    : isAll
      ? t('payroll.accounts.period.all')
      : isWeek && view?.from
        ? formatDayKeyRange(view.from, view.to, dictFor(locale).date.months, locale === 'en')
        : (() => {
            const [y, m] = period.month.split('-').map(Number);
            return formatMonthYear(y!, m! - 1, locale);
          })();
  const openingLabel = isWeek
    ? t('payroll.statement.periodOpening')
    : t('payroll.accounts.period.opening');
  const changePeriod = (next: string) => {
    const p = new URLSearchParams(params);
    if (period && next === currentKey) p.delete('month');
    else p.set('month', next);
    setParams(p, { replace: true });
  };

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  const allRows = useMemo(() => data?.rows ?? [], [data]);
  const cols = useMemo(
    () =>
      new Map(
        allRows.map((r) => [r.workerId, r.period ? periodColumns(r.period) : null]),
      ),
    [allRows],
  );
  // Xarajat ustuni faqat shu davrda kimdadir bo'lsa — aks holda hamma
  // qatorda «—» turgan bo'sh ustun.
  const showExpenses = [...cols.values()].some((c) => (c?.expenses ?? 0) > 0.009);
  // Oy boshi hammada 0 bo'lsa (birinchi oy) — bo'sh ustun kerak emas.
  const showOpening =
    !isAll && [...cols.values()].some((c) => Math.abs(c?.opening ?? 0) > 0.009);

  const roleOptions = useMemo(
    () =>
      // Filtr — lavozim: yuvuvchi + qadoqlovchi bitta «Tsex xodimi».
      ROLE_ORDER.filter((r) => allRows.some((x) => positionKey(x.role) === r)).map((r) => ({
        value: r,
        label: `${roles[r] ?? r} (${allRows.filter((x) => positionKey(x.role) === r).length})`,
      })),
    [allRows, roles],
  );

  const balanceOptions = useMemo(
    () => [
      {
        value: 'company_owes',
        label: t('payroll.accounts.companyOwes'),
      },
      {
        value: 'worker_owes',
        label: t('payroll.accounts.workerOwes'),
      },
    ],
    [t],
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((r) => {
      if (roleFilter && positionKey(r.role) !== roleFilter) return false;
      if (q && !r.workerName.toLowerCase().includes(q)) return false;
      const bal = Number(r.balance);
      if (balanceFilter === 'company_owes' && !(bal > 0.009)) return false;
      if (balanceFilter === 'worker_owes' && !(bal < -0.009)) return false;
      return true;
    });
  }, [allRows, search, roleFilter, balanceFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / limit));
  const safePage = Math.min(page, totalPages);
  const rowOffset = (safePage - 1) * limit;
  const pagedRows = filteredRows.slice(rowOffset, rowOffset + limit);

  // Filtr yoki sahifa hajmi o'zgarsa — birinchi sahifaga qaytamiz.
  useOnValueChange(
    [search, roleFilter, balanceFilter, limit].join('|'),
    () => setPage(1),
  );

  const total = sumColumns(
    filteredRows.map((r) => cols.get(r.workerId)).filter((c): c is PeriodColumns => !!c),
  );
  const hasFilters = !!search || !!roleFilter || !!balanceFilter;

  const paginationMeta = {
    total: filteredRows.length,
    page: safePage,
    limit,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('payroll.accounts.title')}
        description={t('payroll.accounts.description')}
        icon={HandCoins}
      />

      {/* Birinchi yuklanishda — standart «Sahifa yuklanmoqda»: bo'sh kartalar
          va nol raqamlar «hech kimga pul yo'q» deb o'qilardi. */}
      {isLoading ? <LoadingState kind="data" /> : (
      <>
      {/* Davr tanlagichi va raqamlar — BITTA blok: tanlagich aynan shu
          raqamlarni boshqaradi (birinchi karta bundan mustasno — u bugungi
          holat). Alohida qatorda turganda sahifa tepasida yolg'iz osilib
          qolardi. Kartalar ichki ramkasiz (`bare`) — karta ichida karta
          ikki qavat chegara berardi. */}
      <Card className="overflow-hidden">
        {period ? (
          <div className="border-b border-border/50 bg-muted/20 px-3 py-2.5">
            <PeriodSwitcher
              value={period.month}
              firstMonth={period.firstMonth}
              currentMonth={period.currentMonth}
              onChange={changePeriod}
              fetching={isFetching}
              view={view}
            />
          </div>
        ) : null}
        {/* Telefonda: birinchi raqam (bugungi holat) to'liq kenglikda,
            davr raqamlari yonma-yon — uchtasi ustma-ust tursa ro'yxat
            ekrandan pastga tushib ketardi. */}
        <div className="grid grid-cols-2 sm:grid-cols-3">
          <div className="col-span-2 border-b border-border/50 sm:col-span-1 sm:border-b-0 sm:border-r">
            <FinanceSummaryCard
              bare
              icon={Wallet}
              label={t('payroll.accounts.period.owedToday')}
              value={formatMoney(data?.totalOwedToWorkers ?? 0)}
              hint={t('payroll.accounts.period.owedTodayHint')}
              tone="amber"
            />
          </div>
          <div className="border-r border-border/50">
            <FinanceSummaryCard
              bare
              icon={Briefcase}
              label={t('payroll.accounts.period.earnedIn', { period: periodLabel })}
              value={formatMoney(total.earned)}
              hint={t('payroll.accounts.period.earnedInHint')}
              tone="blue"
            />
          </div>
          <div>
            <FinanceSummaryCard
              bare
              icon={Coins}
              label={t('payroll.accounts.period.paidIn', { period: periodLabel })}
              value={formatMoney(total.paid)}
              hint={t('payroll.accounts.period.paidInHint')}
              tone="green"
            />
          </div>
        </div>
      </Card>

      <PaginatedListViewControlled
        toolbar={
          <ListToolbar
        total={filteredRows.length}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('payroll.accounts.searchPlaceholder')}
        filters={[
          {
            key: 'role',
            label: t('payroll.table.role'),
            value: roleFilter,
            options: roleOptions,
            onChange: setRoleFilter,
          },
          {
            key: 'balance',
            label: t('payroll.accounts.balanceFilter'),
            value: balanceFilter,
            options: balanceOptions,
            onChange: (v) => setBalanceFilter(v as BalanceFilter),
          },
        ]}
        onClear={() => {
          setSearch('');
          setRoleFilter('');
          setBalanceFilter('');
        }}
        showClear={hasFilters}
      />
        }
        isLoading={isLoading}
        dataLength={filteredRows.length}
        meta={filteredRows.length > 0 ? paginationMeta : undefined}
        emptyTitle={t('payroll.accounts.empty')}
        onPageChange={setPage}
        onLimitChange={setLimit}
      >
        {/* Telefonda jadval yon tomonga surilib, eng muhim «Beriladi»
            ekrandan chiqib ketardi — shuning uchun karta. */}
        <ul className="divide-y divide-border/50 md:hidden">
          {pagedRows.map((r) => {
            const c = cols.get(r.workerId);
            return (
              <li key={r.workerId}>
                <button
                  type="button"
                  onClick={() => navigate(`/users/${r.workerId}?tab=account`)}
                  className="w-full px-4 py-3 text-left"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{r.workerName}</p>
                      {r.leftOn ? (
                        <LeftOnLine date={formatDateAbsolute(r.leftOn)} />
                      ) : null}
                      <span
                        className={`mt-0.5 inline-flex w-max rounded-full px-2 py-0.5 text-[11px] font-medium ${positionToneClass(r.role)}`}
                      >
                        {roles[r.role] ?? r.role}
                      </span>
                    </div>
                    {c ? <ClosingAmount c={c} balance={Number(r.balance)} showToday={!isAll && !isCurrent} /> : null}
                  </div>
                  {c ? <MobileFlows c={c} withOpening={showOpening} /> : null}
                </button>
              </li>
            );
          })}
        </ul>
        <Table className="hidden md:table">
          <TableHeader>
            <TableRow>
              <TableIndexHead />
              <TableHead>{t('payroll.table.worker')}</TableHead>
              <TableHead>{t('payroll.table.role')}</TableHead>
              {showOpening ? (
                <TableHead className="text-right">{openingLabel}</TableHead>
              ) : null}
              <TableHead className="text-right">{t('payroll.accounts.period.earned')}</TableHead>
              <TableHead className="text-right">{t('payroll.accounts.period.bonus')}</TableHead>
              <TableHead className="text-right">{t('payroll.accounts.period.penalty')}</TableHead>
              {showExpenses ? (
                <TableHead className="text-right">{t('payroll.accounts.period.expenses')}</TableHead>
              ) : null}
              <TableHead className="text-right">{t('payroll.accounts.period.paid')}</TableHead>
              <TableHead className="text-right">
                {isWeek
                  ? t('payroll.statement.periodClosing')
                  : isAll || isCurrent
                    ? t('payroll.accounts.period.now')
                    : t('payroll.accounts.period.closing')}
              </TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.map((r, index) => (
              <TableRow
                key={r.workerId}
                className="cursor-pointer"
                onClick={() => navigate(`/users/${r.workerId}?tab=account`)}
              >
                <TableIndexCell index={index} rowOffset={rowOffset} />
                {/* Ism va rol — ALOHIDA ustunlar va ikkalasi ham qisilmaydi:
                    ilgari rol ism ostida turar, tor ekranda esa ism ikki-uch
                    qatorga bo'linib ketardi. */}
                <TableCell className="whitespace-nowrap font-medium">
                  {r.workerName}
                  {/* Ishdan ketgani — qoldiq YAKUNIY hisob. Ilgari qator
                      faol xodimdek turardi va kassir buni bilmasdi. */}
                  {r.leftOn ? (
                    <LeftOnLine date={formatDateAbsolute(r.leftOn)} />
                  ) : null}
                </TableCell>
                <TableCell>
                  <span
                    className={`inline-flex w-max whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${positionToneClass(r.role)}`}
                  >
                    {roles[r.role] ?? r.role}
                  </span>
                </TableCell>
                {/* Qator TENGLAMA: chapdan o'ngga qo'shilsa oxirgi ustun chiqadi
                    (`periodColumns`). Hammasi tanlangan davrniki; «Beriladi» —
                    joriy oyda va «Hammasi» da bugungi qoldiqning o'zi. */}
                <PeriodCells
                  c={cols.get(r.workerId) ?? null}
                  withOpening={showOpening}
                  withExpenses={showExpenses}
                  balance={Number(r.balance)}
                  showToday={!isAll && !isCurrent}
                />
                <TableCell>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </TableCell>
              </TableRow>
            ))}
            {filteredRows.length > 1 ? (
              <TableRow className="bg-muted/30 font-medium hover:bg-muted/30">
                <TableCell />
                <TableCell className="whitespace-nowrap">
                  {t('payroll.statement.months.total')}
                </TableCell>
                <TableCell />
                <PeriodCells
                  c={total}
                  withOpening={showOpening}
                  withExpenses={showExpenses}
                  balance={total.closing}
                  showToday={false}
                  flowsOnly
                />
                <TableCell />
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </PaginatedListViewControlled>
      </>
      )}
    </div>
  );
}

function Amount({
  value,
  sign,
  tone,
}: {
  value: number;
  sign?: '+' | '−';
  tone?: 'good' | 'bad';
}) {
  if (Math.abs(value) < 0.01) return <span className="text-muted-foreground">—</span>;
  // Bekor qilish ustunni manfiy qilishi mumkin — belgi ham almashadi.
  const s = sign && value < 0 ? (sign === '+' ? '−' : '+') : sign;
  return (
    <span
      className={cn(
        'whitespace-nowrap tabular-nums',
        tone === 'good' && 'text-emerald-700 dark:text-emerald-400',
        tone === 'bad' && 'text-red-600 dark:text-red-400',
      )}
    >
      {s ? `${s} ` : ''}
      {formatMoney(Math.abs(value))}
    </span>
  );
}

function PeriodCells({
  c,
  withOpening,
  withExpenses,
  balance,
  showToday,
  flowsOnly = false,
}: {
  c: PeriodColumns | null;
  /**
   * «Jami» qatori: faqat harakatlar. Qoldiqlar yig'indisi (qarzdor xodim
   * minus bilan) tepadagi «Xodimlarga beriladi» kartasidan farq qilib,
   * ikkita «jami» bo'lib chalkashtirardi.
   */
  flowsOnly?: boolean;
  withOpening: boolean;
  withExpenses: boolean;
  balance: number;
  /** O'tgan oy: oxirgi ustun oy oxiri, bugungi qoldiq ostida so'nik. */
  showToday: boolean;
}) {
  if (!c) return null;
  return (
    <>
      {withOpening ? (
        <TableCell className="text-right text-muted-foreground">
          {flowsOnly ? null : <Amount value={c.opening} />}
        </TableCell>
      ) : null}
      <TableCell className="text-right">
        <Amount value={c.earned} sign="+" />
      </TableCell>
      <TableCell className="text-right">
        <Amount value={c.bonus} sign="+" tone="good" />
      </TableCell>
      <TableCell className="text-right">
        <Amount value={c.penalty} sign="−" tone="bad" />
      </TableCell>
      {withExpenses ? (
        <TableCell className="text-right">
          <Amount value={c.expenses} sign="+" />
        </TableCell>
      ) : null}
      <TableCell className="text-right text-muted-foreground">
        <Amount value={c.paid} sign="−" />
      </TableCell>
      {flowsOnly ? (
        <TableCell />
      ) : (
      <TableCell className="text-right">
        <ClosingAmount c={c} balance={balance} showToday={showToday} />
      </TableCell>
      )}
    </>
  );
}

function ClosingAmount({
  c,
  balance,
  showToday,
}: {
  c: PeriodColumns;
  balance: number;
  showToday: boolean;
}) {
  const { t } = useTranslation();
  return (
        <span className="inline-flex shrink-0 flex-col items-end">
          <span
            className={cn(
              'text-sm font-semibold tabular-nums',
              c.closing > 0.009 && 'text-amber-700 dark:text-amber-400',
              c.closing < -0.009 && 'text-red-600 dark:text-red-400',
            )}
          >
            {formatMoney(c.closing)}
          </span>
          {c.closing < -0.009 ? (
            <span className="text-[11px] text-muted-foreground">
              {t('payroll.accounts.workerOwes')}
            </span>
          ) : null}
          {showToday && Math.abs(balance - c.closing) > 0.009 ? (
            <span className="text-[11px] text-muted-foreground">
              {t('payroll.accounts.period.today', { amount: formatMoney(balance) })}
            </span>
          ) : null}
        </span>
  );
}

/** Telefon kartasi: davr harakatlari bitta o'raladigan qatorda. */
function MobileFlows({ c, withOpening }: { c: PeriodColumns; withOpening: boolean }) {
  const { t } = useTranslation();
  const parts: { key: string; node: ReactNode }[] = [];
  const add = (key: keyof PeriodColumns, label: string, sign?: '+' | '−', tone?: 'good' | 'bad') => {
    if (Math.abs(c[key]) < 0.01) return;
    parts.push({
      key,
      node: (
        <>
          <span className="text-muted-foreground">{label} </span>
          <Amount value={c[key]} sign={sign} tone={tone} />
        </>
      ),
    });
  };
  if (withOpening) add('opening', t('payroll.accounts.period.opening'));
  add('earned', t('payroll.accounts.period.earned'), '+');
  add('bonus', t('payroll.accounts.period.bonus'), '+', 'good');
  add('penalty', t('payroll.accounts.period.penalty'), '−', 'bad');
  add('expenses', t('payroll.accounts.period.expenses'), '+');
  add('paid', t('payroll.accounts.period.paid'), '−');
  if (!parts.length) return null;
  return (
    <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
      {parts.map((p) => (
        <span key={p.key}>{p.node}</span>
      ))}
    </p>
  );
}
