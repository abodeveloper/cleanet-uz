import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CircleHelp,
  Calculator,
  TrendingDown,
  Clock,
  Plus,
  Check,
  X,
  Receipt,
  Pencil,
  Trash2,
  Wallet,
  ListChecks,
  HandCoins,
  UserRound,
  ClipboardCheck,
} from 'lucide-react';
import { CheckExpenseDialog } from '@/components/finance/CheckExpenseDialog';
import { RejectCashAckDialog } from '@/components/finance/CashAckExpenses';
import { RecordAdjustmentDialog } from '@/components/finance/RecordAdjustmentDialog';
import { useAuthStore } from '@/stores/auth-store';
import { NoteText } from '@/components/common/NoteText';
import { PersonCell } from '@/components/common/PersonCell';
import { canDoAction } from '@/lib/role-access';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import {
  useExpenseSummary,
  useExpensePendingCount,
  useExpenseCheckCount,
  useApproveExpense,
  useDeleteExpense,
  useCashAckExpenses,
  useCashAckExpense,
  type CashAckExpense,
  type Expense } from '@/modules/expenses';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  ConfirmDialog,
  IconActionButton,
  DateRangeFilter, TableIndexHead,
  TableIndexCell,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger } from '@/components/common';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  rejected: 'danger'};

export function ExpensesPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { expenseCategories, expenseStatus, roles } = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === 'company_admin';
  // Moliya ko'rinishi (jamlanma, filtr, «kim qo'shdi» ustuni) — admin va
  // hisobchi. Bu ro'yxatni KO'RISH huquqi.
  const canViewFinance = isAdmin || role === 'cashier';
  // Tasdiqlash/rad etish — sozlanadigan amal. Ilgari bu ham «admin yoki
  // kassir» edi, lekin backend faqat adminni o'tkazardi: kassirga tugma
  // ko'rinib, bosilganda 403 qaytardi.
  const permissions = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canReview = canDoAction(
    role,
    'expense_approve',
    permissions,
    allowedActions,
  );

  // Yo'qolgan buyum sahifasidan «Tovon yozish» havolasi — forma oldindan
  // to'ldirilgan holda ochiladi va `orderItemId` bilan BOG'LANADI.
  const [searchParams, setSearchParams] = useSearchParams();
  const prefillItemId = searchParams.get('orderItemId');
  const [addOpen, setAddOpen] = useState(Boolean(prefillItemId));
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const prefill = prefillItemId
    ? {
        orderItemId: prefillItemId,
        category: searchParams.get('category') ?? undefined,
        amount: searchParams.get('amount') ?? undefined,
        note: searchParams.get('note') ?? undefined,
      }
    : null;
  /**
   * «Tasdiq kutmoqda» — ALOHIDA TAB, kechishlardagi navbat kabi.
   *
   * Nega holat filtri yetarli emas: filtr o'zini bildirmaydi — tasdiqlovchi
   * uni ochib tanlashi kerak. Tab esa sonni o'zi ko'rsatib turadi. Tasdiqlay
   * olmaydigan rol uchun sahifa «mening chiqimlarim» — unga tab chiqmaydi.
   */
  const [tab, setTab] = useState<'queue' | 'check' | 'all'>(() =>
    searchParams.get('tab') === 'check'
      ? 'check'
      : searchParams.get('tab') === 'queue' || searchParams.get('status') === 'pending'
        ? 'queue'
        : 'all',
  );
  // Rahbar KEYIN ko'rib chiqadi (kassa-model.md, 3-qoida) va «Asossiz sarf»
  // dan keyin jarima oynasi ochiladi.
  const [checkTarget, setCheckTarget] = useState<Expense | null>(null);
  const [penaltyFor, setPenaltyFor] = useState<{ e: Expense; note: string } | null>(null);
  // «Kassadan berilishi kutilmoqda» — pulni USHLAB TURGAN odam hal qiladi.
  const [cashRejectTarget, setCashRejectTarget] = useState<CashAckExpense | null>(null);
  const cashAcks = useCashAckExpenses(canViewFinance);
  const ackable = new Map((cashAcks.data ?? []).filter((a) => a.canAck).map((a) => [a.id, a]));
  const cashAck = useCashAckExpense();
  const [editTarget, setEditTarget] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [approveTarget, setApproveTarget] = useState<Expense | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Expense | null>(null);

  const approve = useApproveExpense();
  const remove = useDeleteExpense();

  const filters = useListFilters(
    { status: '', category: '', period: '', dateFrom: '', dateTo: '' },
    300,
    undefined,
    { persistSearchInUrl: true },
  );

  // Kartalar jadval bilan BIR davrni ko'rsatadi: ilgari jadval filtrlanardi-yu,
  // «Chiqimlar» kartasi butun tarix summasini ko'rsatib turardi.
  const summaryQuery = useExpenseSummary(canViewFinance, {
    period: filters.filters.period || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  });
  const summary = summaryQuery.data;
  const pendingCountQuery = useExpensePendingCount(canReview);
  const pendingCount = pendingCountQuery.data ?? 0;
  const checkCount = useExpenseCheckCount(canReview).data ?? 0;
  const showTabs = canReview;
  const isQueue = showTabs && tab === 'queue';
  const isCheck = showTabs && tab === 'check';

  /**
   * Navbatda filtr yo'q va tartib TESKARI: eng uzoq kutgani tepada.
   * Oddiy ro'yxatda esa eng yangisi tepada — u ko'rish uchun, navbat esa
   * ishlash uchun.
   */
  // «Tasdiq kutmoqda» — faqat CHO'NTAK chiqimi (qarz qarori). Korxona puli
  // chiqimini rahbar oldindan tasdiqlamaydi: uni pulni bergan odam hal
  // qiladi, rahbar esa «Ko'rib chiqish» da keyin ko'radi.
  const listParams = isQueue
    ? { status: 'pending', paidBy: 'employee', sortOrder: 'asc' }
    : isCheck
      ? { needsCheck: 'true', sortOrder: 'asc' }
      : filters.params;

  const dateRangeValue = {
    period: filters.filters.period,
    dateFrom: filters.filters.dateFrom,
    dateTo: filters.filters.dateTo};

  const categoryLabel = (value: string) =>
    expenseCategories.find((c) => c.value === value)?.label ?? value;

  /**
   * Filtr paneli + ro'yxat — ikkala tabda ham AYNAN shu, faqat
   * `listParams` boshqacha. Shuning uchun bitta nusxa.
   */
  const listSection = (
    <>
      <PaginatedListView<Expense>
        toolbar={
          canViewFinance && !isQueue ? (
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
                    label: expenseStatus[s]})),
                  onChange: (v) => filters.setFilter('status', v)},
                {
                  key: 'category',
                  label: t('expenses.filters.category'),
                  value: filters.filters.category,
                  options: expenseCategories.map((c) => ({ value: c.value, label: c.label })),
                  onChange: (v) => filters.setFilter('category', v)},
              ]}
              onClear={filters.clearAll}
              showClear={filters.hasActiveFilters}
            />
          ) : undefined
        }
        queryKey={['expenses', 'list', listParams]}
        url="/expenses"
        params={listParams}
        emptyTitle={
          isQueue ? t('expenses.queueEmpty') : isCheck ? t('expenses.check.empty') : t('expenses.empty')
        }
        hasActiveFilters={!isQueue && filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(rows, { rowOffset }) => (
          // Ixcham kataklar — ustunlar ko'p, keng chet jadvalni ekrandan chiqarardi.
          <Table phone="cards" className="sm:[&_td]:px-3 sm:[&_th]:px-3">
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <TableHead className="whitespace-nowrap">{t('expenses.fields.spentAt')}</TableHead>
                <TableHead className="whitespace-nowrap">{t('expenses.fields.category')}</TableHead>
                <TableHead className="whitespace-nowrap">{t('expenses.fields.amount')}</TableHead>
                <TableHead className="whitespace-nowrap">{t('expenses.fields.paidBy')}</TableHead>
                <TableHead className="min-w-[14rem]">{t('expenses.fields.note')}</TableHead>
                {canViewFinance && (
                  <TableHead className="whitespace-nowrap">{t('expenses.fields.createdBy')}</TableHead>
                )}
                <TableHead className="text-right">{t('common.fields.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((e, index) => (
                <TableRow key={e.id}>
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  {/* Sana va vaqt — IKKI qatorda: bitta qatorda ustun juda
                      keng bo'lib, jadvalni ekrandan chiqarib yuborardi. */}
                  <TableCell className="whitespace-nowrap">
                    {(() => {
                      const full = formatDateTime(e.spentAt);
                      const cut = full.lastIndexOf(', ');
                      return cut > 0 ? (
                        <div className="flex flex-col gap-1">
                          <span className="text-sm">{full.slice(0, cut)}</span>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {full.slice(cut + 2)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-sm">{full}</span>
                      );
                    })()}
                  </TableCell>
                  {/* Qisqa ustunlar BO'LINMAYDI: «Oylik / ish haqi», ism va
                      rol ikki-uch qatorga bo'linib, qatorni cho'zib yuborardi. */}
                  <TableCell className="whitespace-nowrap">{categoryLabel(e.category)}</TableCell>
                  {/* Summa va HOLAT bitta katakda — «qancha va qaysi holatda».
                      Alohida «Holat» ustuni izohdan joy olardi. */}
                  <TableCell className="whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1.5">
                      <span className="font-semibold tabular-nums text-red-600">
                        {formatMoney(e.amount)}
                      </span>
                      {/* Rahbar kassir ishlaydigan kassadan yozgan: tasdiq
                          rahbarniki emas, kassirniki — holat buni aytadi. */}
                      {e.awaitingCash ? (
                        <Badge variant="warning">{t('cashAck.awaiting')}</Badge>
                      ) : e.checkResult === 'unjustified' ? (
                        <Badge variant="danger">{t('expenses.check.unjustified.badge')}</Badge>
                      ) : e.status === 'pending' ? (
                        <Badge variant="warning">{t('expenses.awaitingOwner')}</Badge>
                      ) : !isQueue && !isCheck ? (
                        <Badge variant={STATUS_VARIANT[e.status] ?? 'outline'}>
                          {expenseStatus[e.status] ?? e.status}
                        </Badge>
                      ) : null}
                    </div>
                  </TableCell>
                  {/* Kim to'ladi — belgi bilan (kassa / xodim), qatorlar
                      orasi ochiq. Ilgari to'rt qator bir-biriga yopishib turardi. */}
                  <TableCell className="whitespace-nowrap">
                    {/* Ish haqi chiqimi — HISOBLASH (xodimga qarz), kassadan
                        pul chiqmaydi: pul xodimga berilganda «Xodimlarga
                        berilgan» bo'lib chiqadi. Ilgari bu qatorlarda
                        «Kassadan» yozilar va rahbar pul ikki marta chiqdi
                        deb o'ylardi. */}
                    {e.category === 'salary' ? (
                      <div className="flex flex-col items-start gap-1">
                        <span className="inline-flex items-center gap-1.5 text-sm">
                          <Calculator className="size-4 shrink-0 text-muted-foreground" />
                          {t('expenses.paidBy.accrual')}
                        </span>
                        <span className="max-w-[12rem] whitespace-normal text-xs text-muted-foreground">
                          {t('expenses.paidBy.accrualHint')}
                        </span>
                      </div>
                    ) : (
                    <div className="flex flex-col items-start gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-sm">
                        {e.paidBy === 'employee' ? (
                          <UserRound className="size-4 shrink-0 text-violet-600 dark:text-violet-400" />
                        ) : (
                          <Wallet className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                        {e.paidBy === 'employee' && e.payerName
                          ? e.payerName
                          : t(`expenses.paidBy.${e.paidBy ?? 'company_cash'}`)}
                      </span>
                      {e.paidBy === 'employee' ? (
                        <span className="text-xs text-muted-foreground">
                          {t('expenses.paidBy.employee')}
                        </span>
                      ) : null}
                      {e.paidBy === 'employee' && e.status === 'approved' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={e.reimbursedAt ? 'success' : 'warning'}>
                            {e.reimbursedAt
                              ? t('expenses.reimbursed')
                              : t('expenses.awaitingReimbursement')}
                          </Badge>
                          {/* Qaytarish — XODIM HISOBIDA (pul berish bitta joyda):
                              o'sha yerga oyna ochiq holda olib boradi. */}
                          {!e.reimbursedAt && e.payerId && canViewFinance ? (
                            <Link
                              to={`/users/${e.payerId}?tab=account&reimburse=${Math.max(
                                0,
                                Math.round(
                                  Number(
                                    e.reimburseToClose ??
                                      Number(e.amount) - Number(e.reimbursedAmount ?? 0),
                                  ),
                                ),
                              )}`}
                              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-primary hover:underline"
                            >
                              <HandCoins className="size-3.5" />
                              {t('expenses.reimburseAction')}
                            </Link>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    )}
                  </TableCell>
                  {/* Izoh — TO'LIQ, qisqartirilmaydi (foydalanuvchi: «… qilib
                      qo'yma»). Ustun qolgan joyni egallaydi, matn o'raladi. */}
                  <TableCell className="min-w-[14rem] max-w-[28rem] text-sm text-muted-foreground">
                    {e.note ? (
                      <p className="break-words">
                        <NoteText>{e.note}</NoteText>
                      </p>
                    ) : (
                      '—'
                    )}
                    {e.status === 'rejected' && e.rejectReason && (
                      <span className="mt-0.5 block text-xs text-red-500">
                        {t('expenses.rejectedReason', { reason: e.rejectReason })}
                      </span>
                    )}
                  </TableCell>
                  {canViewFinance && (
                    <TableCell>
                      <PersonCell
                        name={e.createdByName}
                        role={e.createdByRole}
                        roleLabel={e.createdByRole ? (roles[e.createdByRole] ?? e.createdByRole) : null}
                      />
                    </TableCell>
                  )}
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {/* Chek — amallar qatorida: alohida ustun faqat bitta
                          belgi uchun jadvalni ekrandan chiqarib yuborardi. */}
                      {e.receiptUrl ? (
                        <a
                          href={mediaUrl(e.receiptUrl) ?? '#'}
                          target="_blank"
                          rel="noreferrer"
                          title={t('expenses.viewReceipt')}
                          aria-label={t('expenses.viewReceipt')}
                          className="inline-flex size-8 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10"
                        >
                          <Receipt className="size-4" />
                        </a>
                      ) : null}
                      {/* Korxona puli: pulni bergan odam «Pul berildi» deydi. */}
                      {e.awaitingCash && ackable.has(e.id) ? (
                        <>
                          <Button
                            size="sm"
                            onClick={() => cashAck.mutate({ id: e.id, accept: true })}
                            disabled={cashAck.isPending}
                          >
                            <Check className="size-3.5" />
                            {t('cashAck.given')}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setCashRejectTarget(ackable.get(e.id) ?? null)}
                          >
                            <X className="size-3.5" />
                            {t('cashAck.reject')}
                          </Button>
                        </>
                      ) : null}
                      {canReview && e.needsCheck ? (
                        <Button size="sm" variant="outline" onClick={() => setCheckTarget(e)}>
                          <ClipboardCheck className="size-3.5" />
                          {t('expenses.check.action')}
                        </Button>
                      ) : null}
                      {canReview && e.status === 'pending' && !e.awaitingCash && (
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
                      {!e.canModify &&
                        !(canReview && e.status === 'pending' && !e.awaitingCash) &&
                        !(e.awaitingCash && ackable.has(e.id)) &&
                        !(canReview && e.needsCheck) && (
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
    </>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('finance.expenses.title')}
        description={t('finance.expenses.description')}
        icon={TrendingDown}
        primary={{
          label: t('expenses.form.title'),
          shortLabel: t('common.actions.add'),
          icon: Plus,
          onClick: () => setAddOpen(true),
        }}
        menu={[{ label: t('statusGlossary.button'), icon: CircleHelp, onClick: () => setGlossaryOpen(true) }]}
        help={(compact) => <StaffGuideButton now={{ cashier: 'expense', owner: 'review' }} money compact={compact} />}
      />
      <StatusGlossaryDialog variant="expense" hideTrigger open={glossaryOpen} onOpenChange={setGlossaryOpen} />

      {canViewFinance && (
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
            value={`${formatMoney(summary?.pendingAmount ?? 0)}${summary?.pendingCount ? ` (${summary.pendingCount})` : ""}`}
            tone="amber"
          />
          <FinanceSummaryCard
            icon={Wallet}
            label={t('expenses.summary.unreimbursed')}
            value={`${formatMoney(summary?.unreimbursedAmount ?? 0)}${summary?.unreimbursedCount ? ` (${summary.unreimbursedCount})` : ""}`}
            tone="violet"
          />
        </div>
      )}

      {showTabs ? (
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as 'queue' | 'check' | 'all')}
          className="space-y-6"
        >
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              <TabsTrigger value="queue" className={segmentTabsTrigger}>
                <ListChecks className="size-4 shrink-0 opacity-70" />
                {t('expenses.tabs.queue')}
                {pendingCount > 0 ? (
                  <span className={segmentTabsCountBadge}>{pendingCount}</span>
                ) : null}
              </TabsTrigger>
              {/* Ko'rib chiqish — ish TO'XTAMAYDI, shuning uchun son qizil emas. */}
              <TabsTrigger value="check" className={segmentTabsTrigger}>
                <ClipboardCheck className="size-4 shrink-0 opacity-70" />
                {t('expenses.tabs.check')}
                {checkCount > 0 ? (
                  <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">
                    {checkCount}
                  </span>
                ) : null}
              </TabsTrigger>
              <TabsTrigger value="all" className={segmentTabsTrigger}>
                <TrendingDown className="size-4 shrink-0 opacity-70" />
                {t('expenses.tabs.all')}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Bitta panel — qiymati doim faol tabga teng, ya'ni jadval
              takrorlanmaydi, lekin tab'lar panelsiz qolmaydi. */}
          <TabsContent value={tab} className="mt-0 space-y-6">
            {listSection}
          </TabsContent>
        </Tabs>
      ) : (
        listSection
      )}

      <AddExpenseDialog
        // `key` — havoladan kelgan qiymatlar bilan toza nusxa ochilsin.
        key={prefillItemId ?? 'new'}
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          // Oyna yopilganda havoladagi parametrlar tozalanadi — aks holda
          // sahifani yangilaganda forma qayta ochilaverardi.
          if (!open && prefillItemId) {
            const next = new URLSearchParams(searchParams);
            for (const k of ['orderItemId', 'category', 'amount', 'note']) {
              next.delete(k);
            }
            setSearchParams(next, { replace: true });
          }
        }}
        prefill={prefill}
      />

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
          amount: formatMoney(deleteTarget?.amount ?? '0')})}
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
                name: approveTarget?.payerName ?? approveTarget?.createdByName ?? ''})
            : t('expenses.approveDesc', {
                amount: formatMoney(approveTarget?.amount ?? '0')})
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
      <RejectCashAckDialog expense={cashRejectTarget} onClose={() => setCashRejectTarget(null)} />
      <CheckExpenseDialog
        expense={checkTarget}
        onClose={() => setCheckTarget(null)}
        onUnjustified={(e, note) => setPenaltyFor({ e, note })}
      />
      {/* «Asossiz sarf» — pul ketgan, chiqim qoladi; jarima ish haqi yo'li bilan
          (rahbar summani o'zgartirishi yoki yopishi mumkin). */}
      {penaltyFor?.e.createdById ? (
        <RecordAdjustmentDialog
          open
          kind="penalty"
          onOpenChange={(o) => !o && setPenaltyFor(null)}
          workerId={penaltyFor.e.createdById}
          workerName={penaltyFor.e.createdByName ?? ''}
          workerRole={penaltyFor.e.createdByRole ?? 'cashier'}
          defaultPenaltyType="other"
          defaultAmount={Math.round(Number(penaltyFor.e.amount))}
          defaultNote={t('expenses.check.penaltyNote', {
            amount: formatMoney(Number(penaltyFor.e.amount)),
            note: penaltyFor.note,
          })}
        />
      ) : null}
    </div>
  );
}
