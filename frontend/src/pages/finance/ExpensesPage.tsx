import { useState } from 'react';
import {
  TrendingDown,
  Clock,
  Plus,
  Check,
  X,
  Receipt,
  Pencil,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import {
  useExpenseSummary,
  useApproveExpense,
  useDeleteExpense,
  type Expense,
} from '@/modules/expenses';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  ConfirmDialog,
  IconActionButton,
  DateRangeFilter,
  DateRangeChips,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
import { AddExpenseDialog } from '@/components/finance/AddExpenseDialog';
import { RejectExpenseDialog } from '@/components/finance/RejectExpenseDialog';
import { useListFilters } from '@/hooks/useListFilters';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatMoney } from '@/lib/utils';
import { mediaUrl } from '@/lib/media-url';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';
import { FinanceSummaryCard } from './FinanceSummaryCard';

const STATUS_VARIANT: Record<string, 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export function ExpensesPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { expenseCategories, expenseStatus, roles } = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === 'company_admin';
  // Chiqimni boshqarish/tasdiqlash: admin va hisobchi (operator moliyadan chiqarilgan).
  const canManage = isAdmin || role === 'cashier';

  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [approveTarget, setApproveTarget] = useState<Expense | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Expense | null>(null);

  const summaryQuery = useExpenseSummary(canManage);
  const summary = summaryQuery.data;
  const approve = useApproveExpense();
  const remove = useDeleteExpense();

  const filters = useListFilters(
    { status: '', category: '', period: '', dateFrom: '', dateTo: '' },
    300,
    undefined,
    { persistSearchInUrl: true },
  );

  const dateRangeValue = {
    period: filters.filters.period,
    dateFrom: filters.filters.dateFrom,
    dateTo: filters.filters.dateTo,
  };

  const categoryLabel = (value: string) =>
    expenseCategories.find((c) => c.value === value)?.label ?? value;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('finance.expenses.title')}
        description={t('finance.expenses.description')}
        icon={TrendingDown}
        action={
          <div className="flex flex-wrap gap-2">
            <StatusGlossaryDialog variant="expense" />
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="size-4" />
              {t('expenses.form.title')}
            </Button>
          </div>
        }
      />

      {canManage && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FinanceSummaryCard
            icon={TrendingDown}
            label={t('expenses.summary.totalApproved')}
            value={formatMoney(summary?.totalApproved ?? 0)}
            tone="red"
          />
          <FinanceSummaryCard
            icon={Clock}
            label={t('expenses.summary.pending')}
            value={`${summary?.pendingCount ?? 0} · ${formatMoney(summary?.pendingAmount ?? 0)}`}
            tone="amber"
          />
          <FinanceSummaryCard
            icon={Wallet}
            label={t('expenses.summary.unreimbursed')}
            value={`${summary?.unreimbursedCount ?? 0} · ${formatMoney(summary?.unreimbursedAmount ?? 0)}`}
            tone="violet"
          />
        </div>
      )}

      {canManage && (
        <ListToolbar
          search={filters.search}
          onSearchChange={filters.setSearch}
          searchPlaceholder={t('expenses.searchPlaceholder')}
          dateFilter={<DateRangeFilter value={dateRangeValue} onChange={filters.setFilters} label={t('common.dateFilter.bySpent')} />}
          filters={[
            {
              key: 'status',
              label: t('expenses.filters.status'),
              value: filters.filters.status,
              options: ['pending', 'approved', 'rejected'].map((s) => ({
                value: s,
                label: expenseStatus[s],
              })),
              onChange: (v) => filters.setFilter('status', v),
            },
            {
              key: 'category',
              label: t('expenses.filters.category'),
              value: filters.filters.category,
              options: expenseCategories.map((c) => ({ value: c.value, label: c.label })),
              onChange: (v) => filters.setFilter('category', v),
            },
          ]}
          onClear={filters.clearAll}
          showClear={filters.hasActiveFilters}
        />
      )}

      {canManage && <DateRangeChips value={dateRangeValue} onChange={filters.setFilters} />}

      <PaginatedListView<Expense>
        queryKey={['expenses', 'list', filters.params]}
        url="/expenses"
        params={filters.params}
        emptyTitle={t('expenses.empty')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(rows, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <TableHead className="whitespace-nowrap">{t('expenses.fields.spentAt')}</TableHead>
                <TableHead>{t('expenses.fields.category')}</TableHead>
                <TableHead>{t('expenses.fields.amount')}</TableHead>
                <TableHead>{t('expenses.fields.paidBy')}</TableHead>
                <TableHead>{t('expenses.fields.note')}</TableHead>
                {canManage && <TableHead>{t('expenses.fields.createdBy')}</TableHead>}
                <TableHead>{t('expenses.fields.receipt')}</TableHead>
                <TableHead>{t('common.fields.status')}</TableHead>
                <TableHead className="text-right">{t('common.fields.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((e, index) => (
                <TableRow key={e.id}>
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(e.spentAt)}
                  </TableCell>
                  <TableCell>{categoryLabel(e.category)}</TableCell>
                  <TableCell>
                    <span className="font-semibold tabular-nums text-red-600">
                      {formatMoney(e.amount)}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm">
                    <span className="block">
                      {t(`expenses.paidBy.${e.paidBy ?? 'company_cash'}`)}
                    </span>
                    {e.paidBy === 'employee' && (
                      <>
                        {e.payerName && (
                          <span className="block text-xs text-muted-foreground">
                            {e.payerName}
                          </span>
                        )}
                        {e.status === 'approved' && (
                          <Badge
                            variant={e.reimbursedAt ? 'success' : 'warning'}
                            className="mt-1"
                          >
                            {e.reimbursedAt
                              ? t('expenses.reimbursed')
                              : t('expenses.awaitingReimbursement')}
                          </Badge>
                        )}
                      </>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[220px] text-sm text-muted-foreground">
                    {e.note ?? '—'}
                    {e.status === 'rejected' && e.rejectReason && (
                      <span className="mt-0.5 block text-xs text-red-500">
                        {t('expenses.rejectedReason', { reason: e.rejectReason })}
                      </span>
                    )}
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-sm">
                      {e.createdByName ?? '—'}
                      {e.createdByRole && (
                        <span className="block text-xs text-muted-foreground">
                          {roles[e.createdByRole] ?? e.createdByRole}
                        </span>
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    {e.receiptUrl ? (
                      <a
                        href={mediaUrl(e.receiptUrl) ?? '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                      >
                        <Receipt className="size-4" />
                        {t('expenses.viewReceipt')}
                      </a>
                    ) : (
                      <span className="text-muted-foreground/50">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[e.status] ?? 'outline'}>
                      {expenseStatus[e.status] ?? e.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {canManage && e.status === 'pending' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() => setApproveTarget(e)}
                            disabled={approve.isPending}
                          >
                            <Check className="size-3.5" />
                            {t('expenses.approve')}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRejectTarget(e)}
                          >
                            <X className="size-3.5" />
                            {t('expenses.reject')}
                          </Button>
                        </>
                      )}
                      {e.canModify && (
                        <>
                          <IconActionButton
                            label={t('common.actions.edit')}
                            onClick={() => setEditTarget(e)}
                          >
                            <Pencil className="size-4" />
                          </IconActionButton>
                          <IconActionButton
                            label={t('common.actions.delete')}
                            onClick={() => setDeleteTarget(e)}
                          >
                            <Trash2 className="size-4 text-red-500" />
                          </IconActionButton>
                        </>
                      )}
                      {!e.canModify && !(canManage && e.status === 'pending') && (
                        <span className="text-muted-foreground/50">—</span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>

      <AddExpenseDialog open={addOpen} onOpenChange={setAddOpen} />

      <AddExpenseDialog
        open={editTarget !== null}
        onOpenChange={(v) => { if (!v) setEditTarget(null); }}
        expense={editTarget}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
        title={t('expenses.deleteTitle')}
        description={t('expenses.deleteDesc', {
          amount: formatMoney(deleteTarget?.amount ?? '0'),
        })}
        isLoading={remove.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          remove.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
        }}
      />

      <ConfirmDialog
        open={approveTarget !== null}
        onOpenChange={(v) => { if (!v) setApproveTarget(null); }}
        title={t('expenses.approveTitle')}
        description={
          approveTarget?.paidBy === 'employee'
            ? t('expenses.approveDescEmployee', {
                amount: formatMoney(approveTarget?.amount ?? '0'),
                name: approveTarget?.payerName ?? approveTarget?.createdByName ?? '',
              })
            : t('expenses.approveDesc', {
                amount: formatMoney(approveTarget?.amount ?? '0'),
              })
        }
        confirmLabel={t('expenses.approve')}
        confirmVariant="default"
        isLoading={approve.isPending}
        onConfirm={() => {
          if (!approveTarget) return;
          approve.mutate(approveTarget.id, { onSuccess: () => setApproveTarget(null) });
        }}
      />

      <RejectExpenseDialog
        expense={rejectTarget}
        onClose={() => setRejectTarget(null)}
      />
    </div>
  );
}
