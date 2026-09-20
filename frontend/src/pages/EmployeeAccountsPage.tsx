import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HandCoins, Wallet, UsersRound, Coins, ChevronRight } from 'lucide-react';
import {
  PageHeader,
  ListToolbar,
  PaginatedListViewControlled,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useEmployeeAccounts,
  type EmployeeAccountRow,
} from '@/modules/payroll';
import { DEFAULT_PAGE_SIZE } from '@/modules/pagination';
import { formatMoney } from '@/lib/utils';
import { roleToneClass } from '@/lib/role-tone';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

const ROLE_ORDER: EmployeeAccountRow['role'][] = [
  'washer',
  'packager',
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
  const { roles } = useLabels();
  const navigate = useNavigate();
  const { data, isLoading } = useEmployeeAccounts();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  const allRows = useMemo(() => data?.rows ?? [], [data]);

  const roleOptions = useMemo(
    () =>
      ROLE_ORDER.filter((r) => allRows.some((x) => x.role === r)).map((r) => ({
        value: r,
        label: `${roles[r] ?? r} (${allRows.filter((x) => x.role === r).length})`,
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
      if (roleFilter && r.role !== roleFilter) return false;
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

  const totalPaid = allRows.reduce((s, r) => s + Number(r.paid), 0);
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
    <div className="space-y-6">
      <PageHeader
        title={t('payroll.accounts.title')}
        description={t('payroll.accounts.description')}
        icon={HandCoins}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex flex-1 gap-3 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-3 text-sm text-sky-950 dark:text-sky-100">
          <Wallet className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <div className="min-w-0 space-y-1.5">
            <p className="font-medium leading-snug">
              {t('payroll.accounts.liveBalanceTitle')}
            </p>
            <p className="text-xs leading-relaxed opacity-90">
              {t('payroll.accounts.liveBalanceBody')}
            </p>
            <Button asChild variant="outline" size="sm" className="mt-1 border-sky-300/60 bg-white/70 dark:bg-transparent">
              <Link to="/payroll">
                {t('payroll.accounts.openPayroll')}
              </Link>
            </Button>
          </div>
        </div>
        <div className="flex flex-1 gap-3 rounded-xl border border-border/60 bg-muted/40 px-3.5 py-3 text-sm">
          <HandCoins className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium leading-snug">
              {t('payroll.accounts.penaltyPipelineTitle')}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t('payroll.accounts.penaltyPipelineBody')}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <FinanceSummaryCard
          icon={Wallet}
          label={t('payroll.accounts.totalOwed')}
          value={formatMoney(data?.totalOwedToWorkers ?? 0)}
          tone="amber"
        />
        <FinanceSummaryCard
          icon={UsersRound}
          label={t('payroll.accounts.workers')}
          value={String(allRows.length)}
          tone="blue"
        />
        <FinanceSummaryCard
          icon={Coins}
          label={t('payroll.accounts.totalPaid')}
          value={formatMoney(totalPaid)}
          tone="green"
        />
      </div>

      <ListToolbar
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

      <PaginatedListViewControlled
        isLoading={isLoading}
        dataLength={filteredRows.length}
        meta={filteredRows.length > 0 ? paginationMeta : undefined}
        emptyTitle={t('payroll.accounts.empty')}
        onPageChange={setPage}
        onLimitChange={setLimit}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableIndexHead />
              <TableHead>{t('payroll.table.worker')}</TableHead>
              <TableHead>{t('payroll.table.role')}</TableHead>
              <TableHead className="text-right">
                {t('payroll.accounts.accrued')}
              </TableHead>
              <TableHead className="text-right">
                {t('payroll.accounts.pending')}
              </TableHead>
              <TableHead className="text-right">
                {t('payroll.accounts.reimbursable')}
              </TableHead>
              <TableHead className="text-right">
                {t('payroll.accounts.paid')}
              </TableHead>
              <TableHead className="text-right">
                {t('payroll.accounts.balance')}
              </TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.map((r, index) => (
              <TableRow
                key={r.workerId}
                className="cursor-pointer"
                onClick={() => navigate(`/payroll/accounts/${r.workerId}`)}
              >
                <TableIndexCell index={index} rowOffset={rowOffset} />
                <TableCell className="font-medium">{r.workerName}</TableCell>
                <TableCell>
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${roleToneClass(r.role)}`}
                  >
                    {roles[r.role] ?? r.role}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatMoney(r.accrued)}
                </TableCell>
                {/* To'planmoqda — hali yopilmagan. Ko'k: bu «ishlab
                    topildi, lekin muhrlanmagan», ya'ni na xato, na
                    ogohlantirish. 0 bo'lsa so'nik turadi. */}
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {Number(r.pending) > 0 ? (
                    <span className="font-medium text-sky-700 dark:text-sky-400">
                      {formatMoney(r.pending)}
                    </span>
                  ) : (
                    formatMoney(0)
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {Number(r.reimbursable) > 0 ? (
                    <span className="font-medium text-amber-700 dark:text-amber-400">
                      {formatMoney(r.reimbursable)}
                    </span>
                  ) : (
                    formatMoney(0)
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatMoney(r.paid)}
                </TableCell>
                <TableCell className="text-right">
                  <BalanceCell balance={Number(r.balance)} />
                </TableCell>
                <TableCell>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </PaginatedListViewControlled>
    </div>
  );
}

function BalanceCell({ balance }: { balance: number }) {
  const { t } = useTranslation();
  if (Math.abs(balance) < 0.01) {
    return (
      <span className="text-sm text-muted-foreground tabular-nums">
        {formatMoney(0)}
      </span>
    );
  }
  const companyOwes = balance > 0;
  return (
    <span className="inline-flex flex-col items-end">
      <span
        className={`text-sm font-semibold tabular-nums ${
          companyOwes
            ? 'text-amber-700 dark:text-amber-400'
            : 'text-red-600 dark:text-red-400'
        }`}
      >
        {formatMoney(Math.abs(balance))}
      </span>
      <span className="text-[11px] text-muted-foreground">
        {companyOwes
          ? t('payroll.accounts.companyOwes')
          : t('payroll.accounts.workerOwes')}
      </span>
    </span>
  );
}
