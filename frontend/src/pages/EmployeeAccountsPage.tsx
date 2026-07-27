import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HandCoins, Wallet, UsersRound, Coins, ChevronRight } from 'lucide-react';
import {
  PageHeader,
  ListToolbar,
  PaginatedListViewControlled,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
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
  useEmployeeAccounts,
  type EmployeeAccountRow,
} from '@/modules/payroll';
import { DEFAULT_PAGE_SIZE } from '@/modules/pagination';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

const ROLE_ORDER: EmployeeAccountRow['role'][] = [
  'washer',
  'packager',
  'driver',
  'operator',
  'cashier',
  'company_admin',
];

const roleTone: Record<string, string> = {
  washer: 'bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
  packager: 'bg-teal-100 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300',
  driver: 'bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300',
  operator: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  cashier: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  company_admin: 'bg-muted text-muted-foreground',
};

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

  useEffect(() => {
    setPage(1);
  }, [search, roleFilter, balanceFilter, limit]);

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
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                      roleTone[r.role] ?? 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {roles[r.role] ?? r.role}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatMoney(r.accrued)}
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
