import { withRole } from '@/modules/text/join-text';
import { useState, Children, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Gavel,
  History,
  PackageSearch,
  PackageX,
  Pencil,
  PlusCircle,
  RotateCcw,
  Ruler,
  Trash2,
  Undo2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog, IconActionButton, DetailHeader, DetailSection, InfoCallout, LoadingState } from '@/components/common';
import { AddExpenseDialog } from '@/components/finance/AddExpenseDialog';
import { RecordAdjustmentDialog } from '@/components/finance/RecordAdjustmentDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Expense } from '@/modules/expenses';
import { useDeleteExpense } from '@/modules/expenses';
import { roleAcceptsManualPenalty } from '@/lib/penalty-types';
import { surfaceInsetPanel } from '@/lib/semantic-surfaces';
import { cn, formatMoney, formatMeasureValue, formatSqMeterLabel } from '@/lib/utils';
import {
  lastHandledAction,
  lastHandledActionKey,
  useLossCase,
  useLossStaffOptions,
  useMarkLossItemFound,
  useReopenLossCase,
  useResolveLossCase,
  usefulLossReason,
  foundConfirmWarnings,
  foundDescriptionKey,
  FOUND_WARNING_KEYS,
  netLossState,
  useMarkLossItemMistake,
  type LossCaseCompensation,
  type LossCaseHistoryEntry,
  type LossCasePenalty,
  type LossResolveOutcome,
} from '@/modules/losses';
import { useCancelAdjustment } from '@/modules/payroll';
import { CancelAdjustmentDialog } from '@/components/payroll/CancelAdjustmentDialog';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { physicalLocationLabelKey, placeWithArea } from '@/modules/orders/utils/physical-locations';
import { physicalLocationIcon } from '@/modules/orders';

const RESOLVE_OUTCOMES: readonly LossResolveOutcome[] = [
  'compensated',
  'written_off',
];

function outcomeBadgeVariant(
  outcome: string | null | undefined,
): 'success' | 'info' | 'muted' | 'outline' | 'warning' {
  switch (outcome) {
    case 'found':
      return 'success';
    case 'compensated':
      return 'info';
    case 'written_off':
      return 'muted';
    case 'entry_error':
      return 'outline';
    default:
      return 'muted';
  }
}

function lossItemMeasure(item: {
  unitType: string | null;
  quantity: number | null;
  width: string | null;
  length: string | null;
  area: string | null;
}): string | null {
  if (item.unitType === 'piece') {
    return item.quantity != null ? `${item.quantity}` : null;
  }
  if (item.unitType === 'kg') {
    const kg = formatMeasureValue(item.area);
    return kg ? `${kg} kg` : null;
  }
  return (
    formatSqMeterLabel({
      width: item.width,
      length: item.length,
      area: item.area,
    }) || null
  );
}

function FactChip({
  icon: Icon,
  label,
  value,
  emphasize,
}: {
  icon: typeof Ruler;
  label: string;
  value: ReactNode;
  emphasize?: boolean;
}) {
  if (value == null || value === '' || value === '—') return null;
  return (
    <div
      className={cn(
        'flex min-w-0 items-start gap-2.5 rounded-xl border px-3 py-2.5',
        emphasize
          ? 'border-primary/25 bg-primary/5'
          : 'border-border/70 bg-card',
      )}
    >
      <span
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
          emphasize
            ? 'bg-primary/10 text-primary'
            : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p
          className={cn(
            'mt-0.5 text-sm leading-snug text-foreground',
            emphasize ? 'font-semibold tabular-nums' : 'font-medium',
          )}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

function CaseHistoryList({
  history,
  formatDateTime,
  roleLabel,
  t,
}: {
  history: LossCaseHistoryEntry[];
  formatDateTime: (value: string) => string;
  roleLabel: (role: string | null) => string | null;
  t: (key: string, params?: Record<string, string>) => string;
}) {
  return (
    <div className="space-y-3 border-t border-border/60 pt-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t('losses.detail.historyTitle')}
      </p>
      <ol className="space-y-0">
        {history.map((entry, index) => {
          const outcomeLabel =
            entry.outcome &&
            (entry.outcome === 'found' ||
              entry.outcome === 'compensated' ||
              entry.outcome === 'written_off' ||
              entry.outcome === 'entry_error')
              ? t(`losses.outcome.${entry.outcome}`)
              : entry.outcome;
          const reopened = entry.type === 'reopened';
          const last = index === history.length - 1;

          return (
            <li key={entry.id} className="flex gap-3">
              <div className="flex w-8 shrink-0 flex-col items-center">
                <span
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full ring-[3px]',
                    reopened
                      ? 'bg-amber-500/15 text-amber-700 ring-amber-500/15 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-700 ring-emerald-500/15 dark:text-emerald-300',
                  )}
                >
                  {reopened ? (
                    <RotateCcw className="size-3.5" />
                  ) : (
                    <Gavel className="size-3.5" />
                  )}
                </span>
                {!last ? (
                  <span className="mt-1 w-px flex-1 bg-border" />
                ) : null}
              </div>
              <div className={cn('min-w-0 flex-1', !last && 'pb-5')}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-medium leading-snug">
                    {reopened
                      ? t('losses.detail.historyReopened')
                      : t('losses.detail.historyResolved')}
                  </p>
                  {outcomeLabel ? (
                    <Badge variant={outcomeBadgeVariant(String(entry.outcome))}>
                      {outcomeLabel}
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {[
                    withRole(entry.actorName, roleLabel(entry.actorRole)),
                    formatDateTime(entry.at),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {reopened && entry.reason ? (
                  <p
                    className={cn(
                      surfaceInsetPanel(),
                      'mt-2 px-3 py-2 text-sm leading-relaxed text-muted-foreground',
                    )}
                  >
                    <span className="font-medium text-foreground">
                      {t('losses.detail.reason')}:{' '}
                    </span>
                    {entry.reason}
                  </p>
                ) : null}
                {entry.conclusion ? (
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {reopened
                        ? t('losses.detail.previousConclusion')
                        : t('losses.detail.conclusion')}
                      :{' '}
                    </span>
                    {entry.conclusion}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
function compensationToExpense(entry: LossCaseCompensation): Expense {
  return {
    id: entry.id,
    amount: entry.amount,
    category: entry.category || 'compensation',
    note: entry.note,
    receiptUrl: entry.receiptUrl,
    spentAt: entry.spentAt,
    status: entry.status as Expense['status'],
    paidBy: (entry.paidBy as Expense['paidBy']) || 'company_cash',
    payerId: entry.payerId,
    payerName: entry.payerName,
    reimbursedAt: null,
    rejectReason: null,
    createdByRole: null,
    createdByName: entry.createdByName,
    reviewedByName: null,
    reviewedAt: null,
    createdAt: entry.spentAt,
    canModify: entry.canModify,
  };
}

function MoneySection({
  title,
  empty,
  action,
  children,
}: {
  title: string;
  empty: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const hasItems = Children.toArray(children).length > 0;

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-foreground">{title}</h3>
        {action}
      </div>
      {hasItems ? (
        <ul
          className={surfaceInsetPanel(
            'divide-y divide-border/50 overflow-hidden',
          )}
        >
          {children}
        </ul>
      ) : (
        <p
          className={cn(
            surfaceInsetPanel(),
            'border-dashed px-3.5 py-4 text-sm text-muted-foreground',
          )}
        >
          {empty}
        </p>
      )}
    </section>
  );
}

function MoneyEntryRow({
  amount,
  meta,
  actions,
  amountClassName,
}: {
  amount: string;
  meta: string;
  actions?: ReactNode;
  amountClassName?: string;
}) {
  return (
    <li className="flex items-center justify-between gap-3 px-3.5 py-3">
      <div className="min-w-0 space-y-0.5">
        <p
          className={cn(
            'text-[15px] font-semibold tabular-nums tracking-tight',
            amountClassName,
          )}
        >
          {amount}
        </p>
        {meta ? (
          <p className="truncate text-xs text-muted-foreground">{meta}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-0.5">{actions}</div>
      ) : null}
    </li>
  );
}

/**
 * YO'QOTISH ISHI — alohida ish joyi.
 *
 * Ro'yxat (`/losses`) faqat navbat. Ish joyi: buyum konteksti (o'lchov/
 * joy), izlash izi, tovon/jarima va yopish. Buyum sahifasi sex tarixini
 * saqlaydi — pul va yopish u yerda emas.
 */
export function LossCaseDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { orderStatus, roles, serviceUnits, expenseStatus } = useLabels();
  const detail = useLossCase(id || null);
  const staffOptions = useLossStaffOptions(!!id);
  const resolve = useResolveLossCase();
  const reopen = useReopenLossCase();
  const markFound = useMarkLossItemFound();
  const markMistake = useMarkLossItemMistake();
  const deleteExpense = useDeleteExpense();
  const cancelPenalty = useCancelAdjustment();
  const queryClient = useQueryClient();

  const [resolveOpen, setResolveOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [confirmFound, setConfirmFound] = useState(false);
  const [mistakeOpen, setMistakeOpen] = useState(false);
  const [mistakeReason, setMistakeReason] = useState('');
  const [outcome, setOutcome] = useState<LossResolveOutcome>('compensated');
  const [conclusion, setConclusion] = useState('');
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [penaltyDialogOpen, setPenaltyDialogOpen] = useState(false);
  const [deleteMoney, setDeleteMoney] = useState<
    { kind: 'compensation'; entry: LossCaseCompensation } | null
  >(null);
  /**
   * Yo'qotish jarimasi — tizim yozuvi: o'chirilmaydi, sabab bilan BEKOR
   * qilinadi (`adjustment-removal.ts`). Aks holda ish jarimasi xodim
   * hisobidan izsiz yo'qolardi.
   */
  const [cancelPenaltyTarget, setCancelPenaltyTarget] =
    useState<LossCasePenalty | null>(null);

  const stageLabel = (status: string | null) =>
    status
      ? ((orderStatus as Record<string, string>)[status] ?? status)
      : null;

  const handledLabel = (status: string | null) => {
    const action = lastHandledAction(status);
    if (action === 'fallback') {
      return t(lastHandledActionKey(status), {
        stage: stageLabel(status) ?? status ?? '',
      });
    }
    return t(lastHandledActionKey(status));
  };

  const refresh = () => {
    void detail.refetch();
    void queryClient.invalidateQueries({ queryKey: queryKeys.losses.all });
  };

  const submitDeleteMoney = async () => {
    if (!deleteMoney) return;
    await deleteExpense.mutateAsync(deleteMoney.entry.id);
    setDeleteMoney(null);
    refresh();
  };

  const submitResolve = async () => {
    if (!detail.data || conclusion.trim().length < 3) return;
    await resolve.mutateAsync({
      id: detail.data.id,
      data: { outcome, conclusion: conclusion.trim() },
    });
    setResolveOpen(false);
    setConclusion('');
    toast.success(t('losses.toast.resolved'));
  };

  const submitReopen = async () => {
    if (!detail.data || reopenReason.trim().length < 3) return;
    await reopen.mutateAsync({
      id: detail.data.id,
      data: { reason: reopenReason.trim() },
    });
    setReopenOpen(false);
    setReopenReason('');
    toast.success(t('losses.toast.reopened'));
  };

  const submitFound = async () => {
    if (!detail.data) return;
    await markFound.mutateAsync(detail.data.itemId);
    setConfirmFound(false);
    toast.success(t('toast.orders.itemFound'));
    navigate('/losses');
  };

  const submitMistake = async () => {
    if (!detail.data || mistakeReason.trim().length < 3) return;
    await markMistake.mutateAsync({
      itemId: detail.data.itemId,
      reason: mistakeReason.trim(),
    });
    setMistakeOpen(false);
    setMistakeReason('');
    toast.success(t('losses.toast.mistake'));
  };

  if (detail.isLoading) {
    return <LoadingState />;
  }

  if (!detail.data) {
    return (
      <div className="space-y-4 py-10 text-center">
        <p className="text-sm text-muted-foreground">{t('losses.detail.notFound')}</p>
        <Button variant="outline" asChild>
          <Link to="/losses">
            <ArrowLeft className="size-4" />
            {t('losses.actions.backToList')}
          </Link>
        </Button>
      </div>
    );
  }

  const row = detail.data;
  const closed = row.status === 'resolved';
  // lost_item faqat haydovchi/yuvuvchi/qadoqlovchiga — ofis rollari
  // oynada ham chiqmasin (backend ham filtrlaydi, bu zaxira).
  const penaltyStaff = (staffOptions.data ?? []).filter((s) =>
    roleAcceptsManualPenalty(s.role, 'lost_item'),
  );
  const reasonText = usefulLossReason(row.reason);
  const measure = lossItemMeasure(row.item);
  const locationLines = [
    row.item.warehouseLocation
      ? {
          code: 'warehouse_location' as const,
          label: t(physicalLocationLabelKey('warehouse_location')),
          value: row.item.warehouseLocation,
        }
      : null,
    row.item.rackNumber
      ? {
          code: 'packaging_rack' as const,
          label: t(physicalLocationLabelKey('packaging_rack')),
          value: placeWithArea(row.item.rackNumber, row.item.rackAreaName),
        }
      : null,
    row.item.dryingLocation
      ? {
          code: 'drying_location' as const,
          label: t(physicalLocationLabelKey('drying_location')),
          value: placeWithArea(row.item.dryingLocation, row.item.dryingAreaName),
        }
      : null,
    row.item.intakeLocation
      ? {
          code: 'intake_location' as const,
          label: t(physicalLocationLabelKey('intake_location')),
          value: placeWithArea(row.item.intakeLocation, row.item.intakeAreaName),
        }
      : null,
  ].filter(Boolean) as {
    code:
      | 'warehouse_location'
      | 'packaging_rack'
      | 'drying_location'
      | 'intake_location';
    label: string;
    value: string;
  }[];
  const lossState = netLossState(row);

  return (
    <div className="space-y-4">
      <DetailHeader
        back={{ to: '/losses', label: t('nav.losses') }}
        title={row.shortId}
        icon={PackageX}
        description={[
          `№ ${row.orderNumber}`,
          row.customerName,
          row.serviceName,
        ]
          .filter(Boolean)
          .join(', ')}
        actions={
          !closed ? (
            <div className="flex flex-wrap gap-2">
              {row.itemStatus === 'lost' ? (
                <Button
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setConfirmFound(true)}
                >
                  <PackageSearch className="size-3.5" />
                  {t('losses.actions.found')}
                </Button>
              ) : null}
              {row.canMarkMistake ? (
                <Button
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => {
                    setMistakeReason('');
                    setMistakeOpen(true);
                  }}
                >
                  <Ban className="size-3.5" />
                  {t('losses.actions.mistake')}
                </Button>
              ) : null}
              <Button
                className="gap-1.5"
                onClick={() => {
                  setOutcome(
                    row.compensations.length > 0 ? 'compensated' : 'written_off',
                  );
                  setConclusion('');
                  setResolveOpen(true);
                }}
              >
                <Gavel className="size-3.5" />
                {t('losses.actions.resolve')}
              </Button>
            </div>
          ) : row.canReopen ? (
            <Button
              variant="outline"
              className="gap-1.5"
              onClick={() => {
                setReopenReason('');
                setReopenOpen(true);
              }}
            >
              <RotateCcw className="size-3.5" />
              {t('losses.actions.reopen')}
            </Button>
          ) : undefined
        }
      />

      <DetailSection
        icon={PackageX}
        title={t('losses.detail.itemTitle')}
        description={t('losses.detail.itemHint')}
      >
        <div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <FactChip
              icon={PackageX}
              label={t('losses.detail.service')}
              value={
                row.serviceName
                  ? [
                      row.serviceName,
                      row.item.unitType
                        ? serviceUnits[row.item.unitType]
                        : null,
                    ]
                      .filter(Boolean)
                      .join(', ')
                  : null
              }
            />
            <FactChip
              icon={Ruler}
              label={t('tasks.fields.dimensions')}
              value={measure}
            />
            <FactChip
              icon={Wallet}
              label={t('orderDetail.fields.unitPrice')}
              value={
                row.item.unitPrice
                  ? formatMoney(Number(row.item.unitPrice))
                  : null
              }
            />
            <FactChip
              icon={Wallet}
              label={t('losses.columns.itemAmount')}
              value={formatMoney(Number(row.item.amount))}
              emphasize
            />
            {locationLines.map((line) => (
              <FactChip
                key={line.label}
                icon={physicalLocationIcon(line.code)}
                label={line.label}
                value={line.value}
              />
            ))}
          </div>
        </div>
      </DetailSection>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <DetailSection
          icon={History}
          title={t('losses.trace.title')}
          description={
            row.kind === 'missing_at_dispatch' ? t('losses.trace.dispatchContext') : undefined
          }
          action={
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline">{t(`losses.kind.${row.kind}`)}</Badge>
                {closed && row.outcome ? (
                  <Badge variant={outcomeBadgeVariant(row.outcome)}>
                    {t(`losses.outcome.${row.outcome}`)}
                  </Badge>
                ) : (
                  <Badge variant="warning">{t('losses.status.open')}</Badge>
                )}
              </div>
          }
        >
          <div className="space-y-5">
            <ol className="space-y-0">
              <li className="flex gap-3">
                <div className="flex w-3 shrink-0 flex-col items-center">
                  <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary ring-[3px] ring-primary/20" />
                  <span className="mt-1 w-px flex-1 bg-border" />
                </div>
                <div className="min-w-0 pb-5">
                  <p className="text-sm font-medium leading-snug">
                    {row.lastSeenAt
                      ? handledLabel(row.lastSeenStatus)
                      : t('losses.trace.action.unknown')}
                  </p>
                  {row.lastSeenAt ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[
                        withRole(row.lastSeenByName, row.lastSeenByRole ? (roles[row.lastSeenByRole] ?? row.lastSeenByRole) : null),
                        formatDateTime(row.lastSeenAt),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t('losses.trace.noLastSeen')}
                    </p>
                  )}
                </div>
              </li>

              {row.lastSeenAt ? (
                <li className="flex gap-3">
                  <div className="flex w-3 shrink-0 justify-center">
                    <span className="w-px bg-border" />
                  </div>
                  <p className="pb-5 text-xs text-muted-foreground">
                    {t('losses.trace.gap')}
                  </p>
                </li>
              ) : null}

              <li className="flex gap-3">
                <div className="flex w-3 shrink-0 flex-col items-center">
                  <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-destructive ring-[3px] ring-destructive/20" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-snug">
                    {t(`losses.trace.markedByKind.${row.kind}`)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[
                      withRole(row.openedByName, row.openedByRole ? (roles[row.openedByRole] ?? row.openedByRole) : null),
                      formatDateTime(row.openedAt),
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>
              </li>
            </ol>

            {reasonText ? (
              <p className="border-l-2 border-border pl-3 text-sm leading-relaxed">
                <span className="font-medium">{t('losses.detail.reason')}: </span>
                <span className="text-muted-foreground">{reasonText}</span>
              </p>
            ) : null}

            {row.history.length > 0 ? (
              <CaseHistoryList
                history={row.history}
                formatDateTime={formatDateTime}
                roleLabel={(role) =>
                  role ? (roles[role] ?? role) : null
                }
                t={t}
              />
            ) : row.closedAt ? (
              <div
                className={cn(
                  surfaceInsetPanel(),
                  'flex gap-3 px-3.5 py-3 text-sm',
                )}
              >
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t('losses.detail.closedBy')}
                  </p>
                  <p className="mt-0.5 font-medium">
                    {[row.closedByName, formatDateTime(row.closedAt)]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  {row.conclusion ? (
                    <p className="mt-1.5 text-muted-foreground">
                      {t('losses.detail.conclusion')}: {row.conclusion}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 border-t border-border/60 pt-3">
              <Button variant="outline" size="sm" className="gap-1.5" asChild>
                <Link to={`/orders/${row.orderId}`}>
                  {t('losses.actions.openOrder')}
                </Link>
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" asChild>
                <Link to={`/orders/${row.orderId}/items/${row.itemId}`}>
                  {t('losses.actions.openItem')}
                </Link>
              </Button>
            </div>
          </div>
        </DetailSection>

        <DetailSection
          icon={Wallet}
          title={t('losses.detail.moneyTitle')}
          description={t('losses.detail.moneyHint')}
        >
          <div className="space-y-5">
            {!closed && !row.canWriteMoney ? (
              <p className="text-sm text-muted-foreground">
                {t('losses.detail.moneyByOwner')}
              </p>
            ) : null}
            <MoneySection
              title={t('losses.detail.compensation')}
              empty={t('losses.detail.noCompensation')}
              action={
                row.canWriteMoney ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0 gap-1.5"
                    onClick={() => {
                      setEditingExpense(null);
                      setExpenseOpen(true);
                    }}
                  >
                    <PlusCircle className="size-3.5" />
                    {t('losses.actions.addCompensation')}
                  </Button>
                ) : null
              }
            >
              {row.compensations.map((entry) => (
                <MoneyEntryRow
                  key={entry.id}
                  amount={formatMoney(Number(entry.amount))}
                  // Rad etilgani jamiga kirmaydi, kutayotgani hali berilmagan —
                  // holatisiz qatorlar jamiga to'g'ri kelmay qolardi.
                  meta={[
                    entry.status === 'approved'
                      ? null
                      : (expenseStatus[entry.status] ?? entry.status),
                    entry.createdByName,
                    formatDate(entry.spentAt),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  actions={
                    entry.canModify ? (
                      <>
                        {!closed ? (
                          <IconActionButton
                            label={t('common.actions.edit')}
                            onClick={() => {
                              setEditingExpense(compensationToExpense(entry));
                              setExpenseOpen(true);
                            }}
                          >
                            <Pencil className="size-4" />
                          </IconActionButton>
                        ) : null}
                        <IconActionButton
                          label={t('common.actions.delete')}
                          onClick={() =>
                            setDeleteMoney({ kind: 'compensation', entry })
                          }
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </IconActionButton>
                      </>
                    ) : null
                  }
                />
              ))}
            </MoneySection>

            <MoneySection
              title={t('losses.detail.penalty')}
              empty={t('losses.detail.noPenalty')}
              action={
                row.canWriteMoney ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0 gap-1.5"
                    disabled={penaltyStaff.length === 0}
                    onClick={() => setPenaltyDialogOpen(true)}
                  >
                    <PlusCircle className="size-3.5" />
                    {t('losses.actions.addPenalty')}
                  </Button>
                ) : null
              }
            >
              {row.penalties.map((entry) => (
                <MoneyEntryRow
                  key={entry.id}
                  amount={`−${formatMoney(Number(entry.amount))}`}
                  amountClassName="text-destructive"
                  meta={[
                    entry.workerName ?? t('losses.detail.unknownStaff'),
                    formatDate(entry.recordedAt),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  actions={
                    entry.canModify ? (
                      <IconActionButton
                        label={t('payroll.statement.actions.cancel')}
                        onClick={() => setCancelPenaltyTarget(entry)}
                      >
                        <Undo2 className="size-4 text-destructive" />
                      </IconActionButton>
                    ) : null
                  }
                />
              ))}
            </MoneySection>

            <div
              className={cn(
                surfaceInsetPanel(),
                'px-3.5 py-3.5',
                lossState === 'amount' &&
                  Number(row.netLoss) > 0.01 &&
                  'border-destructive/25 bg-destructive/5 dark:border-red-400/30',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {t('losses.columns.netLoss')}
                  </p>
                  {lossState === 'amount' ? (
                    <p className="mt-1 text-xs leading-snug text-muted-foreground tabular-nums">
                      {Number(row.compensatedAmount) > 0.01 &&
                      Number(row.penaltyAmount) > 0.01
                        ? t('losses.netLossHint', {
                            compensated: formatMoney(
                              Number(row.compensatedAmount),
                            ),
                            penalty: formatMoney(Number(row.penaltyAmount)),
                          })
                        : Number(row.compensatedAmount) > 0.01
                          ? `${t('losses.meta.compensation')} ${formatMoney(Number(row.compensatedAmount))}`
                          : `${t('losses.meta.penalty')} ${formatMoney(Number(row.penaltyAmount))}`}
                    </p>
                  ) : null}
                </div>
                {lossState === 'pending' || lossState === 'unrecorded' ? (
                  <span
                    className={cn(
                      'shrink-0 text-sm font-medium',
                      lossState === 'unrecorded'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-muted-foreground',
                    )}
                  >
                    {t(
                      lossState === 'unrecorded'
                        ? 'losses.netLossUnrecorded'
                        : 'losses.netLossPending',
                    )}
                  </span>
                ) : lossState === 'none' ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                    {t('losses.netLossNone')}
                  </span>
                ) : (
                  <span
                    className={cn(
                      'shrink-0 text-lg font-semibold tabular-nums tracking-tight',
                      Number(row.netLoss) < 0.01
                        ? 'text-muted-foreground'
                        : 'text-destructive',
                    )}
                  >
                    {formatMoney(Number(row.netLoss))}
                  </span>
                )}
              </div>
            </div>
          </div>
        </DetailSection>
      </div>

      <ConfirmDialog
        open={confirmFound}
        onOpenChange={setConfirmFound}
        title={t('losses.foundConfirm.title')}
        description={t(foundDescriptionKey(row), {
          shortId: row.shortId,
          orderNumber: row.orderNumber,
        })}
        confirmLabel={t('losses.actions.found')}
        confirmVariant="default"
        isLoading={markFound.isPending}
        onConfirm={() => void submitFound()}
      >
        {foundConfirmWarnings({
          compensatedAmount: row.compensatedAmount,
          penaltyAmount: row.penaltyAmount,
          orderStatus: row.orderStatus,
          orderCancelledByStaff: row.orderCancelledByStaff,
        }).map((key) => (
          <InfoCallout tone="warning" key={key}>
            {t(FOUND_WARNING_KEYS[key])}
          </InfoCallout>
        ))}
      </ConfirmDialog>

      <ConfirmDialog
        open={deleteMoney !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteMoney(null);
        }}
        title={t('expenses.deleteTitle')}
        description={t('expenses.deleteDesc', {
          amount: formatMoney(Number(deleteMoney?.entry.amount ?? 0)),
        })}
        confirmLabel={t('common.actions.delete')}
        confirmVariant="destructive"
        isLoading={deleteExpense.isPending}
        onConfirm={() => void submitDeleteMoney()}
      />

      <CancelAdjustmentDialog
        target={
          cancelPenaltyTarget
            ? { kind: 'penalty', amount: Number(cancelPenaltyTarget.amount) }
            : null
        }
        onOpenChange={(open) => {
          if (!open) setCancelPenaltyTarget(null);
        }}
        isLoading={cancelPenalty.isPending}
        onConfirm={async (reason) => {
          if (!cancelPenaltyTarget) return;
          await cancelPenalty.mutateAsync({ id: cancelPenaltyTarget.id, reason });
          setCancelPenaltyTarget(null);
          refresh();
        }}
      />

      <Dialog
        open={resolveOpen}
        onOpenChange={(open) => {
          if (!open) setResolveOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('losses.resolve.title')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t('losses.resolve.moneyHint')}
            </p>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                {t('losses.resolve.outcomeLabel')}
              </p>
              <div className="grid gap-2">
                {RESOLVE_OUTCOMES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setOutcome(value)}
                    className={`rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                      outcome === value
                        ? 'border-primary bg-primary/5'
                        : 'border-input hover:bg-muted/50'
                    }`}
                  >
                    <span className="font-medium">
                      {t(`losses.outcome.${value}`)}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {t(`losses.resolve.hint.${value}`)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {t('losses.resolve.conclusionLabel')}
                <span className="text-destructive"> *</span>
              </label>
              <textarea
                rows={3}
                value={conclusion}
                onChange={(e) => setConclusion(e.target.value)}
                placeholder={t('losses.resolve.conclusionPlaceholder')}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              disabled={conclusion.trim().length < 3 || resolve.isPending}
              onClick={() => void submitResolve()}
            >
              {t('losses.resolve.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={mistakeOpen} onOpenChange={setMistakeOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('losses.mistake.title')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t('losses.mistake.description', { shortId: row.shortId })}
            </p>
            <div className="space-y-1.5">
              <label
                htmlFor="mistake-reason"
                className="text-xs font-medium text-muted-foreground"
              >
                {t('losses.mistake.reasonLabel')}
              </label>
              <textarea
                id="mistake-reason"
                rows={3}
                value={mistakeReason}
                onChange={(e) => setMistakeReason(e.target.value)}
                placeholder={t('losses.mistake.reasonPlaceholder')}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMistakeOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              disabled={mistakeReason.trim().length < 3 || markMistake.isPending}
              onClick={() => void submitMistake()}
            >
              {t('losses.mistake.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={reopenOpen}
        onOpenChange={(open) => {
          if (!open) setReopenOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('losses.reopen.title')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t('losses.reopen.hint')}
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {t('losses.reopen.reasonLabel')}
                <span className="text-destructive"> *</span>
              </label>
              <textarea
                rows={3}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder={t('losses.reopen.reasonPlaceholder')}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReopenOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              disabled={reopenReason.trim().length < 3 || reopen.isPending}
              onClick={() => void submitReopen()}
            >
              {t('losses.reopen.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddExpenseDialog
        open={expenseOpen}
        onOpenChange={(open) => {
          setExpenseOpen(open);
          if (!open) {
            setEditingExpense(null);
            refresh();
          }
        }}
        expense={editingExpense}
        prefill={{
          category: 'compensation',
          note: editingExpense
            ? undefined
            : t('losses.detail.compensationNote', {
                shortId: row.shortId,
              }),
          orderItemId: row.itemId,
        }}
      />

      {penaltyDialogOpen ? (
        <RecordAdjustmentDialog
          open
          kind="penalty"
          onOpenChange={(open) => {
            setPenaltyDialogOpen(open);
            if (!open) refresh();
          }}
          staffOptions={penaltyStaff}
          roleLabel={(role) => roles[role] ?? role}
          orderItemId={row.itemId}
          defaultPenaltyType="lost_item"
          lockPenaltyType
        />
      ) : null}
    </div>
  );
}
