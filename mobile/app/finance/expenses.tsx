import { useLocalSearchParams } from 'expo-router';
import {
  Check,
  Receipt,
  Trash2,
  TrendingDown,
  X,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import type { Expense } from '@/modules/expenses';
import {
  defaultMoneySource,
  moneyPlaceLabel,
  sortMoneyPlaces,
  useMoneyPlaces,
} from '@/modules/money';
import {
  useApproveExpense,
  useDeleteExpense,
  useCreateExpense,
  useExpensePayers,
  useExpensePendingCount,
  useExpenseSummary,
  useRejectExpense,
} from '@/modules/expenses';
import { queryKeys } from '~/api';
import {
  ActionRow,
  Badge,
  Button,
  Card,
  ConfirmSheet,
  DateField,
  Fab,
  FilterBar,
  FilterChips,
  IconButton,
  ImagePickerField,
  InfiniteList,
  MetricCard,
  MetricGrid,
  NumberField,
  ScreenHeader,
  Select,
  Sheet,
  StatRow,
  Text,
  TextField,
  Callout,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { fromPickedDate } from '~/lib/format-date';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';
import { useRouteFilterSeed } from '~/lib/use-route-filter-seed';
import { canDoAction } from '@/lib/role-access';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import { useCurrentRole } from '~/stores/auth-store';

interface ExpenseFilters extends Record<string, string> {
  status: string;
  category: string;
}

const EXPENSE_DEFAULTS: ExpenseFilters = { status: '', category: '' };

/**
 * Chiqimlar. Maydon xodimi o'z chiqimini kiritadi (tasdiq kutadi),
 * rahbar/hisobchi esa tasdiqlaydi yoki rad etadi — web bilan bir xil oqim.
 */
export default function ExpensesScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const role = useCurrentRole();
  const [createOpen, setCreateOpen] = useState(false);
  const filters = useListFilters<ExpenseFilters>(EXPENSE_DEFAULTS, {
    withDateRange: true,
  });

  // Bildirishnoma/kassa yopishdan kelgan havola: `?tab=queue` — webdagi
  // «Tasdiq kutmoqda» tabining mobil ekvivalenti «kutmoqda» chipi.
  const routeParams = useLocalSearchParams<{ status?: string; tab?: string }>();
  const seededStatus =
    routeParams.tab === 'queue'
      ? 'pending'
      : typeof routeParams.status === 'string' && routeParams.status
        ? routeParams.status
        : '';
  const setFilter = filters.setFilter;
  useRouteFilterSeed(
    seededStatus ? `status=${seededStatus}` : '',
    useCallback(() => {
      if (seededStatus) setFilter('status', seededStatus);
    }, [seededStatus, setFilter]),
  );

  // Jamlanma faqat moliya rollariga ochiq (`/expenses/summary`) — field
  // rolda so'rov 403 qaytarardi.
  const canViewFinance = role === 'company_admin' || role === 'cashier';
  // Kartalar jadval bilan bir davrni ko'rsatadi (web bilan bir xil).
  const summary = useExpenseSummary(canViewFinance, {
    period: filters.dateRange.period || undefined,
    dateFrom: filters.dateRange.dateFrom || undefined,
    dateTo: filters.dateRange.dateTo || undefined,
  });
  const list = useInfiniteList<Expense>(queryKeys.expenses.all, '/expenses', {
    params: filters.params,
  });

  // Tasdiqlash — sozlanadigan amal (rahbar doim, kassir sozlamaga qarab).
  const permissions = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canReview = canDoAction(
    role,
    'expense_approve',
    permissions,
    allowedActions,
  );
  const pendingCount = useExpensePendingCount(canReview).data ?? 0;

  return (
    <>
      <ScreenHeader
        title={t('nav.expenses')}
        subtitle={t('finance.expenses.description')}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        {canViewFinance ? (
          <MetricGrid>
            <MetricCard
              label={t('expenses.summary.totalApproved')}
              value={formatMoney(summary.data?.totalApproved ?? 0)}
              icon={TrendingDown}
              tone="destructive"
            />
            <MetricCard
              label={t('expenses.summary.pending')}
              value={formatMoney(summary.data?.pendingAmount ?? 0)}
              icon={Receipt}
              tone="warning"
              hint={`${summary.data?.pendingCount ?? 0}`}
            />
          </MetricGrid>
        ) : null}
        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          dateLabel={t('common.dateFilter.bySpent')}
          groups={[
            {
              key: 'category',
              label: t('expenses.filters.category'),
              value: filters.filters.category,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                ...labels.expenseCategories,
              ],
            },
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(key as keyof ExpenseFilters, value)
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
        <FilterChips
          value={filters.filters.status}
          onChange={(value) => filters.setFilter('status', value)}
          options={[
            { value: '', label: t('common.dateFilter.all') },
            {
              value: 'pending',
              label: labels.expenseStatus.pending,
              // Tasdiqlovchi uchun son — chip o'zi «ish bor» deb turadi.
              count: canReview ? pendingCount : undefined,
            },
            { value: 'approved', label: labels.expenseStatus.approved },
            { value: 'rejected', label: labels.expenseStatus.rejected },
          ]}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<Expense>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(expense) => expense.id}
          renderItem={(expense) => (
            <ExpenseCard
              expense={expense}
              canReview={canReview}
              // Server aytadi: o'chirish/tahrir huquqi (oylik chiqimi
              // bo'lsa yoki tasdiqlangan bo'lsa — false).
              canDelete={expense.canModify}
            />
          )}
          groupByDate={(expense) => expense.spentAt}
          hasFab
          emptyIcon={Receipt}
          emptyTitle={t('expenses.empty')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>

      <CreateExpenseSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
      />

      <Fab
        accessibilityLabel={t('expenses.form.title')}
        onPress={() => setCreateOpen(true)}
      />
    </>
  );
}

function ExpenseCard({
  expense,
  canReview,
  canDelete,
}: {
  expense: Expense;
  canReview: boolean;
  canDelete: boolean;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();
  const approve = useApproveExpense();
  const reject = useRejectExpense();
  const remove = useDeleteExpense();

  const [sheet, setSheet] = useState<null | 'reject' | 'delete'>(null);
  const [reason, setReason] = useState('');

  const category =
    labels.expenseCategories.find((item) => item.value === expense.category)
      ?.label ?? expense.category;

  return (
    <Card
      tone={expense.status === 'rejected' ? 'destructive' : 'default'}
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text variant="subheading">{category}</Text>
          <Text variant="caption" tone="muted">
            {formatDate(expense.spentAt)}
            {expense.payerName ? ` · ${expense.payerName}` : ''}
          </Text>
          {expense.note ? (
            <Text variant="body" tone="muted" numberOfLines={2}>
              {expense.note}
            </Text>
          ) : null}
        </View>
        <View className="items-end gap-1">
          <Text variant="subheading">{formatMoney(expense.amount)}</Text>
          <Badge
            label={
              expense.awaitingCash
                ? t('cashAck.awaiting')
                : expense.status === 'pending'
                  ? t('expenses.awaitingOwner')
                  : expense.checkResult === 'unjustified'
                    ? t('expenses.check.unjustified.badge')
                    : (labels.expenseStatus[expense.status] ?? expense.status)
            }
            tone={
              expense.status === 'approved'
                ? 'success'
                : expense.status === 'rejected'
                  ? 'destructive'
                  : 'warning'
            }
          />
        </View>
      </View>

      {expense.rejectReason ? (
        <StatRow
          label={t('expenses.rejectReasonLabel')}
          value={expense.rejectReason}
          tone="destructive"
        />
      ) : null}

      {(canReview && expense.status === 'pending' && !expense.awaitingCash) || canDelete ? (
        <ActionRow>
          {canReview && expense.status === 'pending' && !expense.awaitingCash ? (
            <>
              {/* Rad etish sababi bilan: usiz xodim nima uchun rad
                  etilganini bilmaydi va yana o'shani kiritadi. */}
              <Button
                label={t('expenses.reject')}
                icon={X}
                variant="outline"
                className="flex-1"
                onPress={() => {
                  setReason('');
                  setSheet('reject');
                }}
              />
              <Button
                label={t('expenses.approve')}
                icon={Check}
                className="flex-1"
                haptic="success"
                loading={approve.isPending}
                onPress={() => approve.mutate(expense.id)}
              />
            </>
          ) : null}
          {canDelete ? (
            <IconButton
              icon={Trash2}
              accessibilityLabel={t('common.actions.delete')}
              onPress={() => setSheet('delete')}
            />
          ) : null}
        </ActionRow>
      ) : null}

      <Sheet
        visible={sheet === 'reject'}
        onClose={() => setSheet(null)}
        title={t('expenses.rejectTitle')}
        subtitle={t('expenses.rejectDesc', { amount: formatMoney(expense.amount) })}
      >
        <TextField
          label={t('expenses.rejectReasonLabel')}
          placeholder={t('expenses.rejectReasonPlaceholder')}
          value={reason}
          onChangeText={setReason}
          multiline
        />
        <Button
          label={t('expenses.reject')}
          size="lg"
          fullWidth
          loading={reject.isPending}
          onPress={() =>
            reject.mutate(
              { id: expense.id, reason: reason.trim() || undefined },
              { onSuccess: () => setSheet(null) },
            )
          }
        />
      </Sheet>

      <ConfirmSheet
        visible={sheet === 'delete'}
        onClose={() => setSheet(null)}
        title={t('expenses.deleteTitle')}
        description={t('expenses.deleteDesc', { amount: formatMoney(expense.amount) })}
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(expense.id, { onSuccess: () => setSheet(null) })
        }
      />
    </Card>
  );
}

function CreateExpenseSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();
  const role = useCurrentRole();
  const create = useCreateExpense();
  const payers = useExpensePayers();

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [paidBy, setPaidBy] = useState<'company_cash' | 'employee'>('company_cash');
  const [payerId, setPayerId] = useState('');
  const [sourcePick, setSourcePick] = useState<string | null>(null);
  const [spentAt, setSpentAt] = useState(new Date());
  const [receipts, setReceipts] = useState<string[]>([]);

  const canChoosePayer = role === 'company_admin' || role === 'cashier';
  // Korxona puli qayerdan to'landi — web `AddExpenseDialog` bilan bir xil qoida.
  const { data: places } = useMoneyPlaces(visible && canChoosePayer && paidBy === 'company_cash');
  const sources = sortMoneyPlaces((places ?? []).filter((p) => p.canSend && p.kind !== 'click'));
  const source = sources.find((p) => p.id === sourcePick) ?? defaultMoneySource(sources);
  const placeName = (p: (typeof sources)[number]) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('expenses.form.title')}
      subtitle={t('expenses.form.description')}
      scrollable
    >
      <NumberField
        label={t('expenses.fields.amount')}
        value={amount}
        onChangeValue={setAmount}
        placeholder={t('common.fields.moneyPlaceholder')}
      />

      <Select
        label={t('expenses.fields.category')}
        value={category}
        onChange={setCategory}
        options={labels.expenseCategories}
      />

      {canChoosePayer ? (
        <>
          <Select<'company_cash' | 'employee'>
            label={t('expenses.fields.paidBy')}
            value={paidBy}
            onChange={setPaidBy}
            options={[
              { value: 'company_cash', label: t('expenses.paidBy.company_cash') },
              { value: 'employee', label: t('expenses.paidBy.employee') },
            ]}
          />
          {paidBy === 'company_cash' && sources.length > 1 ? (
            <Select
              label={t('expenses.form.source')}
              value={source?.id ?? null}
              onChange={setSourcePick}
              options={sources.map((p) => ({ value: p.id, label: placeName(p) }))}
            />
          ) : null}
          {/* Kassir ishlaydigan kassa: rahbar yozgan chiqim kassir tasdig'ini kutadi. */}
          {paidBy === 'company_cash' &&
          ((role !== 'company_admin' && role !== 'cashier') ||
            (source?.kind === 'cash_drawer' && source.instantIn === false)) ? (
            <Callout tone="info" title={t('cashAck.dialogHint')} />
          ) : null}
          {paidBy === 'employee' ? (
            <Select
              label={t('expenses.form.payer')}
              value={payerId}
              onChange={setPayerId}
              options={(payers.data ?? []).map((payer) => ({
                value: payer.id,
                label: payer.fullName,
              }))}
            />
          ) : null}
        </>
      ) : null}

      <DateField value={spentAt} onChange={setSpentAt} />

      <TextField
        label={t('common.fields.notes')}
        value={note}
        onChangeText={setNote}
        multiline
      />

      <ImagePickerField
        label={t('expenses.form.receipt')}
        hint={t('tasks.driver.receiptHint')}
        value={receipts}
        onChange={setReceipts}
        max={1}
      />

      <Button
        label={t('common.actions.save')}
        size="lg"
        fullWidth
        haptic="success"
        loading={create.isPending}
        disabled={!category || (toNumberValue(amount) ?? 0) <= 0}
        onPress={() =>
          create.mutate(
            {
              amount: toNumberValue(amount) ?? 0,
              category,
              note: note.trim() || undefined,
              paidBy: canChoosePayer ? paidBy : undefined,
              payerId:
                canChoosePayer && paidBy === 'employee'
                  ? payerId || undefined
                  : undefined,
              sourcePlaceId:
                canChoosePayer && paidBy === 'company_cash' ? source?.id : undefined,
              spentAt: fromPickedDate(spentAt),
              receiptUrl: receipts[0],
            },
            {
              onSuccess: () => {
                setAmount('');
                setCategory('');
                setNote('');
                setReceipts([]);
                onClose();
              },
            },
          )
        }
      />
    </Sheet>
  );
}
