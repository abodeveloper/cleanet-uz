import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  Gift,
  Gavel,
  HandCoins,
  Pencil,
  Plus,
  ReceiptText,
  SearchX,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  PageHeader,
  LoadingState,
  EmptyState,
  IconActionButton,
  ConfirmDialog,
  ListToolbar,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  segmentTabsCountBadge,
} from '@/components/common';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import {
  RecordEmployeePaymentDialog,
  type EditablePayment,
} from '@/components/finance/RecordEmployeePaymentDialog';
import { RecordAdjustmentDialog } from '@/components/finance/RecordAdjustmentDialog';
import { PenaltyTypeBadge } from '@/components/finance/PenaltyTypeBadge';
import { WorkerPayBreakdownDialog } from '@/components/payroll/WorkerPayBreakdownDialog';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useEmployeeAccount,
  useEmployeeAccountPenalties,
  useDeletePayment,
  useDeleteAdjustment,
  type PaymentType,
  type AccountTransaction,
} from '@/modules/payroll';
import {
  AccountBonusesSection,
  AccountPenaltiesSection,
  AccountPocketExpensesSection,
} from '@/components/payroll/AccountSideSections';
import { Pagination, DEFAULT_PAGE_SIZE } from '@/modules/pagination';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useAuthStore } from '@/stores/auth-store';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { toDateLocalValue } from '@/lib/format-date';

const ACCOUNT_TABS = ['ledger', 'bonuses', 'penalties', 'expenses'] as const;
type AccountTab = (typeof ACCOUNT_TABS)[number];

const CREDIT_KINDS = new Set(['accrual', 'expense_due', 'bonus']);
const PAYMENT_KINDS = new Set([
  'advance',
  'settlement',
  'reimbursement',
  'bonus_payout',
]);
/**
 * Naqd mukofot to'lovi bu yerda TAHRIRLANMAYDI: u mukofotga bog'langan
 * (`employee_payment_id`) va yolg'iz o'zgartirilsa summa mukofotdan
 * ajralib ketardi. O'chirish ham mukofot orqali — u ikkalasini birga
 * oladi.
 */
const EDITABLE_PAYMENT_KINDS = new Set([
  'advance',
  'settlement',
  'reimbursement',
]);
const ADJUSTMENT_KINDS = new Set(['bonus', 'penalty']);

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

function matchesLedgerFilter(tx: AccountTransaction, filter: LedgerFilter) {
  if (!filter) return true;
  if (filter === 'accrual') return tx.kind === 'accrual';
  if (filter === 'adjustment') return ADJUSTMENT_KINDS.has(tx.kind);
  if (filter === 'payment') return PAYMENT_KINDS.has(tx.kind);
  if (filter === 'expense') return tx.kind === 'expense_due';
  return true;
}

function matchesLedgerSearch(
  tx: AccountTransaction,
  q: string,
  typeLabel: string,
) {
  if (!q) return true;
  const hay = [
    typeLabel,
    tx.kind,
    tx.note ?? '',
    tx.amount,
    String(tx.date).slice(0, 10),
    tx.periodFrom ? String(tx.periodFrom).slice(0, 10) : '',
    tx.periodTo ? String(tx.periodTo).slice(0, 10) : '',
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}

export function EmployeeAccountDetailPage() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { roles, expenseCategories } = useLabels();
  const { workerId } = useParams<{ workerId: string }>();
  const { data, isLoading } = useEmployeeAccount(workerId);
  const { data: penalties, isLoading: penaltiesLoading } =
    useEmployeeAccountPenalties(workerId);
  const del = useDeletePayment();
  const delAdj = useDeleteAdjustment();
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    amount: string;
    kind: string;
    /** Naqd berilgan mukofot — o'chirilganda to'lov ham o'chadi. */
    paidInCash?: boolean;
  } | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [adjKind, setAdjKind] = useState<'bonus' | 'penalty' | null>(null);
  const [editPayment, setEditPayment] = useState<EditablePayment | null>(null);
  /** Cho'ntak chiqimi qatoridan ochilganda — tayyor tur va summa. */
  const [payPrefill, setPayPrefill] = useState<{
    type: PaymentType;
    amount: number;
  } | null>(null);
  const [breakdownPeriod, setBreakdownPeriod] = useState<{
    fromIso: string;
    toIso: string;
  } | null>(null);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const debouncedLedgerSearch = useDebouncedValue(ledgerSearch, 250);
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('');
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerLimit, setLedgerLimit] = useState(DEFAULT_PAGE_SIZE);
  const [tab, setTab] = useUrlTabs('tab', ACCOUNT_TABS, 'ledger');
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === 'company_admin';
  const canEditPayment = isAdmin || role === 'cashier';

  const categoryLabel = (value: string) =>
    expenseCategories.find((c) => c.value === value)?.label ?? value;

  const filteredTx = useMemo(() => {
    const rows = data?.transactions ?? [];
    const q = debouncedLedgerSearch.trim().toLowerCase();
    return rows.filter((tx) => {
      if (!matchesLedgerFilter(tx, ledgerFilter)) return false;
      const typeLabel = t(`payroll.accounts.${tx.kind}`);
      return matchesLedgerSearch(tx, q, typeLabel);
    });
  }, [data?.transactions, debouncedLedgerSearch, ledgerFilter, t]);

  const ledgerTotalPages = Math.max(
    1,
    Math.ceil(filteredTx.length / ledgerLimit),
  );
  const safeLedgerPage = Math.min(ledgerPage, ledgerTotalPages);
  const pagedTx = filteredTx.slice(
    (safeLedgerPage - 1) * ledgerLimit,
    safeLedgerPage * ledgerLimit,
  );
  const ledgerMeta = {
    total: filteredTx.length,
    page: safeLedgerPage,
    limit: ledgerLimit,
    totalPages: ledgerTotalPages,
    hasNextPage: safeLedgerPage < ledgerTotalPages,
    hasPrevPage: safeLedgerPage > 1,
  };

  const ledgerFiltersActive = Boolean(ledgerSearch.trim() || ledgerFilter);

  const resetLedgerFilters = () => {
    setLedgerSearch('');
    setLedgerFilter('');
    setLedgerPage(1);
  };

  const openCreate = () => {
    setEditPayment(null);
    setPayPrefill(null);
    setPayOpen(true);
  };

  /** «Qoplab berish» — chiqim qatoridan, navbat summasi bilan. */
  const openReimburse = (amountThroughRow: number) => {
    setEditPayment(null);
    setPayPrefill({ type: 'reimbursement', amount: amountThroughRow });
    setPayOpen(true);
  };

  const openEdit = (tx: {
    id: string;
    kind: string;
    amount: string;
    note: string | null;
  }) => {
    if (!EDITABLE_PAYMENT_KINDS.has(tx.kind)) return;
    setPayPrefill(null);
    setEditPayment({
      id: tx.id,
      amount: tx.amount,
      type: tx.kind as PaymentType,
      note: tx.note,
    });
    setPayOpen(true);
  };

  const openAccrualDetail = (tx: {
    periodFrom?: string | null;
    periodTo?: string | null;
  }) => {
    if (!tx.periodFrom || !tx.periodTo) return;
    setBreakdownPeriod({
      // Chegara Toshkent yarim tunida, ya'ni davr boshi UTC da OLDINGI kun
      // bo'lib turadi — xom `slice(0, 10)` bir kun orqaga surib yuborardi.
      fromIso: toDateLocalValue(tx.periodFrom),
      toIso: toDateLocalValue(tx.periodTo),
    });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'bonus' || deleteTarget.kind === 'penalty') {
      await delAdj.mutateAsync({
        id: deleteTarget.id,
        kind: deleteTarget.kind,
      });
    } else {
      await del.mutateAsync(deleteTarget.id);
    }
    setDeleteTarget(null);
  };

  return (
    <div>
      <PageHeader
        title={data?.workerName ?? t('payroll.table.worker')}
        description={data?.role ? roles[data.role] : undefined}
        icon={HandCoins}
        action={
          <div className="flex flex-wrap gap-2">
            {data && canEditPayment && (
              <>
                <Button variant="outline" onClick={() => setAdjKind('bonus')}>
                  <Gift className="size-4" />
                  {t('payroll.adjustment.openBonus')}
                </Button>
                <Button variant="outline" onClick={() => setAdjKind('penalty')}>
                  <Gavel className="size-4" />
                  {t('payroll.adjustment.openPenalty')}
                </Button>
                <Button onClick={openCreate}>
                  <Plus className="size-4" />
                  {t('payroll.accounts.recordPayment')}
                </Button>
              </>
            )}
            <Button variant="outline" asChild>
              <Link to="/payroll/accounts">
                <ArrowLeft className="size-4" />
                {t('common.actions.back')}
              </Link>
            </Button>
          </div>
        }
      />

      {isLoading || !data ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <FinanceSummaryCard
              icon={HandCoins}
              label={t('payroll.accounts.accrued')}
              value={formatMoney(data.accrued)}
              tone={Number(data.accrued) < -0.009 ? 'red' : 'blue'}
              hint={t('payroll.accounts.accruedHint')}
            />
            <FinanceSummaryCard
              icon={Wallet}
              label={t('payroll.accounts.pending')}
              value={formatMoney(data.pending)}
              tone="blue"
              hint={t('payroll.accounts.pendingHint')}
            />
            <FinanceSummaryCard
              icon={Wallet}
              label={t('payroll.accounts.reimbursable')}
              value={formatMoney(data.reimbursable)}
              tone={Number(data.reimbursable) > 0 ? 'amber' : 'teal'}
              hint={t('payroll.accounts.reimbursableHint')}
            />
            <FinanceSummaryCard
              icon={HandCoins}
              label={t('payroll.accounts.paid')}
              value={formatMoney(data.paid)}
              tone="green"
              hint={t('payroll.accounts.paidHint')}
            />
            <BalanceSummary balance={Number(data.balance)} />
          </div>

          <BalanceBreakdown
            accrued={Number(data.accrued)}
            pending={Number(data.pending)}
            pocketExpenses={Number(data.pocketExpensesTotal)}
            paid={Number(data.paid)}
            balance={Number(data.balance)}
            reimbursable={Number(data.reimbursable)}
          />

          <div className="space-y-2">
            <div className={segmentTabsShell}>
              <Tabs
                value={tab}
                onValueChange={(v) => setTab(v as AccountTab)}
              >
                <TabsList className={segmentTabsList}>
                  <TabsTrigger value="ledger" className={segmentTabsTrigger}>
                    {t('payroll.accounts.ledger')}
                    <span className={segmentTabsCountBadge}>
                      {data.transactions.length}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger value="bonuses" className={segmentTabsTrigger}>
                    {t('payroll.accounts.bonusesTitle')}
                    <span className={segmentTabsCountBadge}>
                      {data.bonuses?.length ?? 0}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger value="penalties" className={segmentTabsTrigger}>
                    {t('payroll.accounts.penaltiesTitle')}
                    <span className={segmentTabsCountBadge}>
                      {penalties?.items.length ?? 0}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger value="expenses" className={segmentTabsTrigger}>
                    {t('payroll.accounts.expensesTitle')}
                    <span className={segmentTabsCountBadge}>
                      {data.pocketExpenses?.length ?? 0}
                    </span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {tab === 'ledger'
                ? t('payroll.accounts.ledgerHint')
                : tab === 'bonuses'
                  ? t('payroll.accounts.bonusesHint')
                  : tab === 'penalties'
                    ? t('payroll.accounts.penaltiesHint')
                    : t('payroll.accounts.expensesHint')}
            </p>
          </div>

          {tab === 'bonuses' ? (
            <AccountBonusesSection
              bonuses={data.bonuses ?? []}
              canDelete={isAdmin}
              onDelete={(id, amount, paidInCash) =>
                setDeleteTarget({ id, amount, kind: 'bonus', paidInCash })
              }
            />
          ) : tab === 'penalties' ? (
            <AccountPenaltiesSection
              data={penalties}
              isLoading={penaltiesLoading}
              canDelete={isAdmin}
              onDelete={(id, amount) =>
                setDeleteTarget({ id, amount, kind: 'penalty' })
              }
            />
          ) : tab === 'expenses' ? (
            <AccountPocketExpensesSection
              expenses={data.pocketExpenses ?? []}
              categoryLabel={categoryLabel}
              onReimburse={canEditPayment ? openReimburse : undefined}
            />
          ) : (
          <div className="space-y-3">
            {data.transactions.length > 0 ? (
              <ListToolbar
                search={ledgerSearch}
                onSearchChange={(v) => {
                  setLedgerSearch(v);
                  setLedgerPage(1);
                }}
                searchPlaceholder={t('payroll.accounts.ledgerSearchPlaceholder')}
                filters={[
                  {
                    key: 'type',
                    label: t('payroll.accounts.type'),
                    value: ledgerFilter,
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
                      setLedgerFilter(v as LedgerFilter);
                      setLedgerPage(1);
                    },
                  },
                ]}
                onClear={resetLedgerFilters}
                showClear={ledgerFiltersActive}
              />
            ) : null}

            {data.transactions.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title={t('payroll.accounts.noTx')}
                description={t('payroll.accounts.noTxHint')}
              />
            ) : filteredTx.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title={t('common.emptyFiltered.title')}
                description={t('common.emptyFiltered.description')}
                action={
                  <Button variant="outline" onClick={resetLedgerFilters}>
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
                          <TableHead className="whitespace-nowrap">
                            {t('payroll.accounts.date')}
                          </TableHead>
                          <TableHead>{t('payroll.accounts.type')}</TableHead>
                          <TableHead>{t('payroll.accounts.note')}</TableHead>
                          <TableHead className="text-right whitespace-nowrap">
                            {t('payroll.accounts.effect')}
                          </TableHead>
                          <TableHead className="text-right">
                            {t('payroll.accounts.amount')}
                          </TableHead>
                          <TableHead className="w-24 text-right">
                            {t('common.fields.actions')}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pagedTx.map((tx) => {
                          const isCredit = CREDIT_KINDS.has(tx.kind);
                          return (
                            <TableRow key={tx.id}>
                              <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                                {formatDateTime(tx.date)}
                              </TableCell>
                              <TableCell>
                                <div className="space-y-1">
                                  <span
                                    className={cn(
                                      'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                                      TX_BADGE[tx.kind] ??
                                        'bg-muted text-muted-foreground',
                                    )}
                                  >
                                    {t(`payroll.accounts.${tx.kind}`)}
                                  </span>
                                  <p className="text-[11px] text-muted-foreground">
                                    {t(`payroll.accounts.kindHint.${tx.kind}`)}
                                  </p>
                                </div>
                              </TableCell>
                              <TableCell className="max-w-[320px] text-sm text-muted-foreground">
                                {tx.kind === 'accrual' &&
                                (tx.baseAmount != null ||
                                  tx.periodFrom ||
                                  tx.note) ? (
                                  <button
                                    type="button"
                                    className="w-full space-y-1.5 rounded-md text-left outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
                                    onClick={() => openAccrualDetail(tx)}
                                    disabled={!tx.periodFrom || !tx.periodTo}
                                  >
                                    <p className="font-medium text-foreground">
                                      {tx.periodFrom && tx.periodTo
                                        ? `${formatDate(tx.periodFrom)} — ${formatDate(tx.periodTo)}`
                                        : (tx.note ??
                                          t('payroll.accounts.accrual'))}
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      <span className="inline-flex items-center rounded-md bg-muted/80 px-1.5 py-0.5 text-[11px] tabular-nums text-foreground">
                                        {t('payroll.table.base')}{' '}
                                        {formatMoney(tx.baseAmount ?? 0)}
                                      </span>
                                      <span className="inline-flex items-center rounded-md bg-violet-500/10 px-1.5 py-0.5 text-[11px] tabular-nums text-violet-700 dark:text-violet-400">
                                        {t('payroll.table.variable')}{' '}
                                        {formatMoney(tx.variableAmount ?? 0)}
                                      </span>
                                      {Number(tx.bonusAmount) > 0 ? (
                                        <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400">
                                          {t('payroll.table.bonus')}{' '}
                                          {formatMoney(tx.bonusAmount!)}
                                        </span>
                                      ) : null}
                                      {Number(tx.penaltyAmount) > 0 ? (
                                        <span className="inline-flex items-center rounded-md bg-red-500/10 px-1.5 py-0.5 text-[11px] tabular-nums text-red-600 dark:text-red-400">
                                          {t('payroll.table.penalty')} −
                                          {formatMoney(tx.penaltyAmount!)}
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="text-[11px] text-primary">
                                      {t('payBreakdown.accrualDetail')} →
                                    </p>
                                  </button>
                                ) : tx.kind === 'penalty' ? (
                                  <div className="space-y-1.5">
                                    {tx.penaltyType ? (
                                      <PenaltyTypeBadge type={tx.penaltyType} />
                                    ) : null}
                                    <p>{tx.note ?? '—'}</p>
                                  </div>
                                ) : (
                                  (tx.note ?? '—')
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <span
                                  className={cn(
                                    'inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium',
                                    isCredit
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                      : 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300',
                                  )}
                                >
                                  {isCredit
                                    ? t('payroll.accounts.effectPlus')
                                    : t('payroll.accounts.effectMinus')}
                                </span>
                              </TableCell>
                              <TableCell
                                className={cn(
                                  'text-right font-semibold tabular-nums',
                                  isCredit
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400',
                                )}
                              >
                                {isCredit ? '+' : '−'}
                                {formatMoney(tx.amount)}
                              </TableCell>
                              <TableCell className="text-right">
                                {tx.kind === 'accrual' &&
                                tx.periodFrom &&
                                tx.periodTo ? (
                                  <IconActionButton
                                    label={t('payBreakdown.accrualDetail')}
                                    onClick={() => openAccrualDetail(tx)}
                                  >
                                    <Eye className="size-3.5" />
                                  </IconActionButton>
                                ) : EDITABLE_PAYMENT_KINDS.has(tx.kind) ? (
                                  <div className="flex items-center justify-end gap-0.5">
                                    {canEditPayment && (
                                      <IconActionButton
                                        label={t('common.actions.edit')}
                                        onClick={() => openEdit(tx)}
                                      >
                                        <Pencil className="size-3.5" />
                                      </IconActionButton>
                                    )}
                                    {isAdmin && (
                                      <IconActionButton
                                        label={t('common.actions.delete')}
                                        onClick={() =>
                                          setDeleteTarget({
                                            id: tx.id,
                                            amount: tx.amount,
                                            kind: tx.kind,
                                          })
                                        }
                                      >
                                        <Trash2 className="size-3.5 text-red-500" />
                                      </IconActionButton>
                                    )}
                                  </div>
                                ) : ADJUSTMENT_KINDS.has(tx.kind) &&
                                  isAdmin ? (
                                  <IconActionButton
                                    label={t('common.actions.delete')}
                                    onClick={() =>
                                      setDeleteTarget({
                                        id: tx.id,
                                        amount: tx.amount,
                                        kind: tx.kind,
                                        paidInCash: tx.paidInCash ?? false,
                                      })
                                    }
                                  >
                                    <Trash2 className="size-3.5 text-red-500" />
                                  </IconActionButton>
                                ) : (
                                  <span className="text-muted-foreground/40">
                                    —
                                  </span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="border-t border-border/60 px-4 py-3">
                    <Pagination
                      meta={ledgerMeta}
                      onPageChange={setLedgerPage}
                      onLimitChange={(limit) => {
                        setLedgerLimit(limit);
                        setLedgerPage(1);
                      }}
                    />
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
          )}

          <RecordEmployeePaymentDialog
            open={payOpen}
            onOpenChange={(v) => {
              setPayOpen(v);
              if (!v) {
                setEditPayment(null);
                setPayPrefill(null);
              }
            }}
            workerId={data.workerId}
            workerName={data.workerName}
            balance={Number(data.balance)}
            reimbursable={Number(data.reimbursable)}
            payment={editPayment}
            prefill={payPrefill}
          />

          {adjKind ? (
            <RecordAdjustmentDialog
              open
              kind={adjKind}
              onOpenChange={(open) => {
                if (!open) setAdjKind(null);
              }}
              workerId={data.workerId}
              workerName={data.workerName}
              workerRole={data.role}
            />
          ) : null}
          {breakdownPeriod ? (
            <WorkerPayBreakdownDialog
              open
              onOpenChange={(o) => !o && setBreakdownPeriod(null)}
              workerId={data.workerId}
              workerName={data.workerName}
              fromIso={breakdownPeriod.fromIso}
              toIso={breakdownPeriod.toIso}
              hideAccountLink
            />
          ) : null}

          <ConfirmDialog
            open={deleteTarget !== null}
            onOpenChange={(v) => {
              if (!v) setDeleteTarget(null);
            }}
            title={
              deleteTarget?.kind === 'bonus'
                ? t('payroll.adjustment.deleteTitleBonus')
                : deleteTarget?.kind === 'penalty'
                  ? t('payroll.adjustment.deleteTitlePenalty')
                  : t('payroll.accounts.deletePaymentTitle')
            }
            description={
              deleteTarget?.kind === 'bonus'
                ? deleteTarget.paidInCash
                  ? t('payroll.adjustment.deleteDescBonusPaid', {
                      amount: formatMoney(deleteTarget.amount),
                    })
                  : t('payroll.adjustment.deleteDescBonus', {
                      amount: formatMoney(deleteTarget.amount),
                    })
                : deleteTarget?.kind === 'penalty'
                  ? t('payroll.adjustment.deleteDescPenalty', {
                      amount: formatMoney(deleteTarget.amount),
                    })
                  : t('payroll.accounts.deletePaymentDesc', {
                      type: deleteTarget
                        ? t(`payroll.accounts.${deleteTarget.kind}`)
                        : '',
                      amount: formatMoney(deleteTarget?.amount ?? '0'),
                    })
            }
            isLoading={del.isPending || delAdj.isPending}
            onConfirm={handleDelete}
          />
        </div>
      )}
    </div>
  );
}

/**
 * «Qoldiq qayerdan chiqdi» — kartalardagi sonlar QO'SHILMASDI.
 *
 * Formula `hisoblangan + cho'ntak chiqimlari − berilgan`, ekranda esa
 * chiqimlar o'rniga «qoplab beriladigan» turardi. Odam kartalarni
 * qo'shib ko'rib butunlay boshqa son olardi va qoldiqqa ishonmay
 * qolardi. Shuning uchun hisob OCHIQ yoziladi.
 */
function BalanceBreakdown({
  accrued,
  pending,
  pocketExpenses,
  paid,
  balance,
  reimbursable,
}: {
  accrued: number;
  /** Yopilmagan oraliq — qoldiqning to'la a'zosi, ko'rsatkich emas. */
  pending: number;
  pocketExpenses: number;
  paid: number;
  balance: number;
  reimbursable: number;
}) {
  const { t } = useTranslation();
  const companyOwes = balance > 0;
  const zero = Math.abs(balance) < 0.01;

  const term = (label: string, value: number) => (
    <span className="inline-flex items-baseline gap-1.5 rounded-md bg-muted/70 px-2 py-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold tabular-nums">
        {formatMoney(value)}
      </span>
    </span>
  );

  return (
    <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
      <p className="text-sm font-medium">
        {t('payroll.accounts.balanceFormulaTitle')}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-2 text-muted-foreground">
        {term(t('payroll.accounts.accrued'), accrued)}
        {/* Yopilmagan oraliq faqat BOR bo'lganda chiqadi: har doim
            yopib boradigan korxonada abadiy «+ 0» turishi formulani
            bekorga uzaytirardi. */}
        {Math.abs(pending) > 0.009 ? (
          <>
            <span aria-hidden>+</span>
            {term(t('payroll.accounts.pending'), pending)}
          </>
        ) : null}
        <span aria-hidden>+</span>
        {term(t('payroll.accounts.expensesTitle'), pocketExpenses)}
        <span aria-hidden>−</span>
        {term(t('payroll.accounts.paid'), paid)}
        <span aria-hidden>=</span>
        <span className="inline-flex items-baseline gap-1.5 rounded-md bg-primary/10 px-2 py-1 text-primary">
          <span className="text-xs">
            {zero
              ? t('payroll.accounts.balance')
              : companyOwes
                ? t('payroll.accounts.companyOwes')
                : t('payroll.accounts.workerOwes')}
          </span>
          <span className="text-sm font-semibold tabular-nums">
            {formatMoney(Math.abs(balance))}
          </span>
        </span>
      </div>
      {reimbursable > 0.009 ? (
        // «Qoplab beriladigan» — alohida had EMAS, qoldiqning ichidagi
        // ulush. Buni aytmasak u to'rtinchi qo'shiluvchidek ko'rinardi.
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {t('payroll.accounts.balanceFormulaReimbursable', {
            amount: formatMoney(reimbursable),
          })}
        </p>
      ) : null}
    </div>
  );
}

function BalanceSummary({ balance }: { balance: number }) {
  const { t } = useTranslation();
  const zero = Math.abs(balance) < 0.01;
  const companyOwes = balance > 0;
  const tone = zero ? 'default' : companyOwes ? 'amber' : 'red';
  const label = zero
    ? t('payroll.accounts.balance')
    : companyOwes
      ? t('payroll.accounts.companyOwes')
      : t('payroll.accounts.workerOwes');
  return (
    <FinanceSummaryCard
      icon={HandCoins}
      label={label}
      value={formatMoney(Math.abs(balance))}
      tone={tone}
      hint={t('payroll.accounts.balanceHint')}
    />
  );
}
