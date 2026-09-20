import { useMemo, useState } from 'react';
import {
  Eye,
  HandCoins,
  Receipt,
  ReceiptText,
  SearchX,
  Wallet,
} from 'lucide-react';
import {
  PageHeader,
  LoadingState,
  EmptyState,
  ListToolbar,
  IconActionButton,
} from '@/components/common';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { SectionHeading } from '@/pages/dashboard/_components';
import { WorkerPayBreakdownDialog } from '@/components/payroll/WorkerPayBreakdownDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Pagination, DEFAULT_PAGE_SIZE } from '@/modules/pagination';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useMyAccount, type AccountTransaction } from '@/modules/payroll';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { toDateLocalValue } from '@/lib/format-date';

const CREDIT_KINDS = new Set(['accrual', 'expense_due', 'bonus']);
const ADJUSTMENT_KINDS = new Set(['bonus', 'penalty']);
const PAYMENT_KINDS = new Set([
  'advance',
  'settlement',
  'reimbursement',
  'bonus_payout',
]);

type LedgerFilter = '' | 'accrual' | 'adjustment' | 'payment' | 'expense';

const TX_BADGE: Record<string, string> = {
  accrual:
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  bonus:
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  expense_due:
    'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300',
  advance: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
  settlement:
    'bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300',
  bonus_payout:
    'bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300',
  reimbursement:
    'bg-orange-100 text-orange-900 dark:bg-orange-950/50 dark:text-orange-300',
  penalty: 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300',
};

function matchesFilter(tx: AccountTransaction, filter: LedgerFilter) {
  if (!filter) return true;
  if (filter === 'accrual') return tx.kind === 'accrual';
  if (filter === 'adjustment') return ADJUSTMENT_KINDS.has(tx.kind);
  if (filter === 'payment') return PAYMENT_KINDS.has(tx.kind);
  if (filter === 'expense') return tx.kind === 'expense_due';
  return true;
}

/**
 * Mening hisobim — «menga hozir qancha to‘lanadi».
 * Admin «Xodim hisobi» sahifasi bilan bir xil tuzilma, faqat ko‘rish rejimida.
 */
export function MyAccountSelfPage() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { expenseCategories } = useLabels();
  const account = useMyAccount();

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 250);
  const [filter, setFilter] = useState<LedgerFilter>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [period, setPeriod] = useState<{
    fromIso: string;
    toIso: string;
  } | null>(null);

  const categoryLabel = (value: string) =>
    expenseCategories.find((c) => c.value === value)?.label ?? value;

  const filtered = useMemo(() => {
    const rows = account.data?.transactions ?? [];
    const q = debounced.trim().toLowerCase();
    return rows.filter((tx) => {
      if (!matchesFilter(tx, filter)) return false;
      if (!q) return true;
      return [
        t(`payroll.accounts.${tx.kind}`),
        tx.note ?? '',
        tx.amount,
        String(tx.date).slice(0, 10),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [account.data?.transactions, debounced, filter, t]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * limit, safePage * limit);

  const openAccrual = (tx: AccountTransaction) => {
    if (!tx.periodFrom || !tx.periodTo) return;
    setPeriod({
      // Chegara Toshkent yarim tunida, ya'ni davr boshi UTC da OLDINGI kun
      // bo'lib turadi — xom `slice(0, 10)` bir kun orqaga surib yuborardi.
      fromIso: toDateLocalValue(tx.periodFrom),
      toIso: toDateLocalValue(tx.periodTo),
    });
  };

  const balance = Number(account.data?.balance ?? 0);
  const balanceZero = Math.abs(balance) < 0.01;
  const unreimbursed = account.data?.unreimbursedExpenses ?? [];

  return (
    <div>
      <PageHeader
        title={t('nav.myAccount')}
        description={t('myAccountSelf.description')}
        icon={HandCoins}
      />

      {account.isLoading || !account.data ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <FinanceSummaryCard
              icon={HandCoins}
              label={t('payroll.accounts.accrued')}
              value={formatMoney(account.data.accrued)}
              tone="blue"
              hint={t('payroll.accounts.accruedHint')}
            />
            <FinanceSummaryCard
              icon={Wallet}
              label={t('payroll.accounts.pending')}
              value={formatMoney(account.data.pending)}
              tone="blue"
              hint={t('payroll.accounts.pendingHint')}
            />
            <FinanceSummaryCard
              icon={Receipt}
              label={t('payroll.accounts.reimbursable')}
              value={formatMoney(account.data.reimbursable)}
              tone={Number(account.data.reimbursable) > 0 ? 'amber' : 'teal'}
              hint={t('payroll.accounts.reimbursableHint')}
            />
            <FinanceSummaryCard
              icon={HandCoins}
              label={t('payroll.accounts.paid')}
              value={formatMoney(account.data.paid)}
              tone="green"
              hint={t('payroll.accounts.paidHint')}
            />
            <FinanceSummaryCard
              icon={Wallet}
              label={t('payroll.accounts.balance')}
              value={formatMoney(Math.abs(balance))}
              tone={balanceZero ? 'default' : balance > 0 ? 'amber' : 'red'}
              hint={
                balanceZero
                  ? t('myReports.aBalanceZero')
                  : balance > 0
                    ? t('myReports.aBalanceOwed')
                    : t('myReports.aBalanceOverpaid')
              }
            />
          </div>

          {unreimbursed.length > 0 ? (
            <div className="space-y-3">
              <SectionHeading>
                {t('payroll.accounts.unreimbursedTitle')}
              </SectionHeading>
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('payroll.accounts.date')}</TableHead>
                          <TableHead>{t('expenses.fields.category')}</TableHead>
                          <TableHead>{t('payroll.accounts.note')}</TableHead>
                          <TableHead className="text-right">
                            {t('payroll.accounts.amount')}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {unreimbursed.map((e) => (
                          <TableRow key={e.id}>
                            <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                              {formatDateTime(e.spentAt)}
                            </TableCell>
                            <TableCell className="font-medium">
                              {categoryLabel(e.category)}
                            </TableCell>
                            <TableCell className="max-w-[280px] text-sm text-muted-foreground">
                              {e.note ?? '—'}
                            </TableCell>
                            <TableCell className="text-right font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                              {formatMoney(e.amount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : null}

          <div className="space-y-3">
            <div>
              <SectionHeading>{t('payroll.accounts.ledger')}</SectionHeading>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t('myAccountSelf.ledgerHint')}
              </p>
            </div>

            {account.data.transactions.length > 0 ? (
              <ListToolbar
                search={search}
                onSearchChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                searchPlaceholder={t(
                  'payroll.accounts.ledgerSearchPlaceholder',
                )}
                filters={[
                  {
                    key: 'type',
                    label: t('payroll.accounts.type'),
                    value: filter,
                    options: [
                      {
                        value: 'accrual',
                        label: t('payroll.accounts.ledgerFilterAccrual'),
                      },
                      {
                        value: 'adjustment',
                        label: t('payroll.accounts.ledgerFilterAdjustment'),
                      },
                      {
                        value: 'payment',
                        label: t('payroll.accounts.ledgerFilterPayment'),
                      },
                      {
                        value: 'expense',
                        label: t('payroll.accounts.ledgerFilterExpense'),
                      },
                    ],
                    onChange: (v) => {
                      setFilter(v as LedgerFilter);
                      setPage(1);
                    },
                  },
                ]}
                onClear={() => {
                  setSearch('');
                  setFilter('');
                  setPage(1);
                }}
                showClear={Boolean(search.trim() || filter)}
              />
            ) : null}

            {account.data.transactions.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title={t('payroll.accounts.noTx')}
                description={t('myAccountSelf.noTxHint')}
              />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title={t('common.emptyFiltered.title')}
                description={t('common.emptyFiltered.description')}
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch('');
                      setFilter('');
                      setPage(1);
                    }}
                  >
                    {t('common.filters.clear')}
                  </Button>
                }
              />
            ) : (
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('payroll.accounts.date')}</TableHead>
                          <TableHead>{t('payroll.accounts.type')}</TableHead>
                          <TableHead>{t('payroll.accounts.note')}</TableHead>
                          <TableHead className="text-right">
                            {t('payroll.accounts.amount')}
                          </TableHead>
                          <TableHead className="w-12" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paged.map((tx) => {
                          const credit = CREDIT_KINDS.has(tx.kind);
                          const isAccrual =
                            tx.kind === 'accrual' &&
                            !!tx.periodFrom &&
                            !!tx.periodTo;
                          return (
                            <TableRow key={tx.id}>
                              <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                                {formatDateTime(tx.date)}
                              </TableCell>
                              <TableCell>
                                <span
                                  className={cn(
                                    'inline-flex rounded-md px-2 py-0.5 text-xs font-medium',
                                    TX_BADGE[tx.kind] ?? 'bg-muted',
                                  )}
                                >
                                  {t(`payroll.accounts.${tx.kind}`)}
                                </span>
                              </TableCell>
                              <TableCell className="max-w-[360px]">
                                {isAccrual ? (
                                  <button
                                    type="button"
                                    className="space-y-1.5 text-left"
                                    onClick={() => openAccrual(tx)}
                                  >
                                    <p className="font-medium text-foreground">
                                      {`${formatDate(tx.periodFrom!)} — ${formatDate(tx.periodTo!)}`}
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      <span className="inline-flex rounded-md bg-muted/80 px-1.5 py-0.5 text-[11px] tabular-nums">
                                        {t('payroll.table.base')}{' '}
                                        {formatMoney(tx.baseAmount ?? 0)}
                                      </span>
                                      <span className="inline-flex rounded-md bg-violet-500/10 px-1.5 py-0.5 text-[11px] tabular-nums text-violet-700 dark:text-violet-400">
                                        {t('payroll.table.variable')}{' '}
                                        {formatMoney(tx.variableAmount ?? 0)}
                                      </span>
                                      {Number(tx.bonusAmount) > 0 ? (
                                        <span className="inline-flex rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400">
                                          {t('payroll.table.bonus')}{' '}
                                          {formatMoney(tx.bonusAmount!)}
                                        </span>
                                      ) : null}
                                      {Number(tx.penaltyAmount) > 0 ? (
                                        <span className="inline-flex rounded-md bg-red-500/10 px-1.5 py-0.5 text-[11px] tabular-nums text-red-600">
                                          {t('payroll.table.penalty')} −
                                          {formatMoney(tx.penaltyAmount!)}
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="text-[11px] text-primary">
                                      {t('payBreakdown.accrualDetail')} →
                                    </p>
                                  </button>
                                ) : (
                                  <span className="text-sm text-muted-foreground">
                                    {tx.note ?? '—'}
                                  </span>
                                )}
                              </TableCell>
                              <TableCell
                                className={cn(
                                  'text-right font-semibold tabular-nums',
                                  credit
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400',
                                )}
                              >
                                {credit ? '+' : '−'}
                                {formatMoney(tx.amount)}
                              </TableCell>
                              <TableCell className="text-right">
                                {isAccrual ? (
                                  <IconActionButton
                                    label={t('payBreakdown.accrualDetail')}
                                    onClick={() => openAccrual(tx)}
                                  >
                                    <Eye className="size-3.5" />
                                  </IconActionButton>
                                ) : null}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="border-t border-border/60 px-4 py-3">
                    <Pagination
                      meta={{
                        total: filtered.length,
                        page: safePage,
                        limit,
                        totalPages,
                        hasNextPage: safePage < totalPages,
                        hasPrevPage: safePage > 1,
                      }}
                      onPageChange={setPage}
                      onLimitChange={(l) => {
                        setLimit(l);
                        setPage(1);
                      }}
                    />
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          <WorkerPayBreakdownDialog
            open={!!period}
            onOpenChange={(open) => {
              if (!open) setPeriod(null);
            }}
            selfMode
            fromIso={period?.fromIso ?? ''}
            toIso={period?.toIso ?? ''}
            includePaid
          />
        </div>
      )}
    </div>
  );
}
