import { useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  CalendarDays,
  Hourglass,
  ChevronLeft,
  ChevronRight,
  Gift,
  HandCoins,
  MoreVertical,
  Pencil,
  ReceiptText,
  Scale,
  Trash2,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import { LoadingState } from '@/components/common';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PenaltyTypeBadge } from '@/components/finance/PenaltyTypeBadge';
import { Button } from '@/components/ui/button';
import { cn, formatMoney } from '@/lib/utils';
import { formatNumber } from '@/lib/number-format';
import { formatMonthYear } from '@/lib/format-date';
import { resources } from '@/i18n/resources';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  STATEMENT_FILTERS,
  filterStatementDays,
  formatDayKeyRange,
  shiftMonth,
  statementEffect,
  workRowUnits,
  type AccountStatement,
  type StatementFilter,
  type StatementRow,
  type StatementRowKind,
} from '@/modules/payroll';

/** Tiyin ko'chirmada ishlatilmaydi — butun so'm. */
const money = (v: number) => formatMoney(Math.round(v));

const ROW_ICON: Record<StatementRowKind, ComponentType<{ className?: string }>> = {
  work: Briefcase,
  salary: CalendarDays,
  adjustment: Scale,
  bonus: Gift,
  penalty: TriangleAlert,
  expense: ReceiptText,
  payout: HandCoins,
  cancellation: Undo2,
};

const ROW_TONE: Record<StatementRowKind, string> = {
  work: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  salary: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  adjustment: 'bg-muted text-muted-foreground',
  bonus:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  penalty: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
  expense: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  payout: 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  cancellation: 'bg-muted text-muted-foreground',
};

export interface StatementActions {
  onEditPayout?: (row: StatementRow) => void;
  onDeletePayout?: (row: StatementRow) => void;
  onDeleteAdjustment?: (row: StatementRow) => void;
  /** Muhrlangan oy / tizim yozgan yozuv — sabab bilan bekor qilish. */
  onCancelAdjustment?: (row: StatementRow) => void;
  /** Qaytarilmagan xarajat — to'lov oynasini tayyor summa bilan ochadi. */
  onReimburse?: (amount: number) => void;
}

/**
 * Xodim hisobi — OYLIK KO'CHIRMA (bank ko'chirmasi modeli).
 *
 * Tepada bitta raqam (hozir beriladi), ostida oy bo'yicha kunma-kun
 * qatorlar va har kun oxiridagi qoldiq. Ilgari sahifada kvitansiya, to'rtta
 * tab va buxgalteriya turlari bilan jurnal turardi — bitta narsa uch xil
 * ko'rinishda. Mantiq `modules/payroll/account-statement.ts` da (mobil
 * ham shuni ishlatadi), invariant backendda: oy boshi + qatorlar = oy
 * oxiri, joriy oyda esa oy oxiri = xodim qoldig'i.
 */
export function AccountStatementView({
  statement,
  isFetching = false,
  month,
  onMonthChange,
  selfView = false,
  orderLinks = false,
  actions = {},
}: {
  statement: AccountStatement | undefined;
  isFetching?: boolean;
  month: string | undefined;
  onMonthChange: (month: string) => void;
  selfView?: boolean;
  /** Buyurtma raqamlari havola bo'lsinmi (buyurtma sahifasini ocha oladiganlar). */
  orderLinks?: boolean;
  actions?: StatementActions;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const { expenseCategories, orderStatus } = useLabels();
  const [filter, setFilter] = useState<StatementFilter>('all');

  if (!statement) return <LoadingState />;

  const who = selfView ? 'self' : 'staff';
  const balance = statement.balance;
  const outcome =
    Math.abs(balance) < 0.01
      ? 'settled'
      : balance > 0
        ? 'companyOwes'
        : 'workerOwes';
  const current = month ?? statement.currentMonth;
  const isCurrent = statement.month === statement.currentMonth;
  const months = resources[locale].date.months;
  const [y, m] = statement.month.split('-').map(Number);
  const monthLabel = formatMonthYear(y!, m! - 1, locale);
  const days = filterStatementDays(statement.days, filter);
  const categoryLabel = (value?: string) =>
    expenseCategories.find((c) => c.value === value)?.label ?? value ?? '';

  const summary: { key: keyof AccountStatement['totals']; sign: string }[] = [
    { key: 'earned', sign: '+' },
    { key: 'bonus', sign: '+' },
    { key: 'penalty', sign: '−' },
    { key: 'expenses', sign: '+' },
    { key: 'paid', sign: '−' },
  ];
  const cancelledNet = statement.totals.cancelled ?? 0;

  const rowText = (row: StatementRow): { title: string; meta: string[] } => {
    switch (row.kind) {
      case 'work': {
        const meta = workRowUnits(row).map((u) =>
          t(`payroll.receipt.units.${u.key}`, { n: formatNumber(u.value) }),
        );
        if ((row.dailyBase ?? 0) > 0) {
          meta.push(
            t('payroll.statement.meta.dailyBase', { amount: money(row.dailyBase!) }),
          );
        }
        return { title: t('payroll.statement.rows.work'), meta };
      }
      case 'salary':
        return {
          title: t('payroll.statement.rows.salary'),
          meta: [
            t('payroll.statement.meta.salary', {
              range: formatDayKeyRange(row.from!, row.to!, months, locale === 'en'),
              days: row.days ?? 0,
              rate: money(row.rate ?? 0),
            }),
          ],
        };
      case 'adjustment':
        return {
          title:
            row.reason === 'sealed'
              ? t('payroll.statement.rows.adjustmentSealed')
              : t('payroll.statement.rows.adjustmentOther'),
          meta: row.reason === 'sealed' ? [t('payroll.statement.meta.sealed')] : [],
        };
      case 'bonus':
        return {
          title: t('payroll.statement.rows.bonus'),
          meta: [
            row.note ?? '',
            row.paidOut ? t('payroll.statement.meta.paidOut') : '',
          ].filter(Boolean),
        };
      case 'penalty':
        return { title: t('payroll.statement.rows.penalty'), meta: [row.note ?? ''].filter(Boolean) };
      case 'expense':
        return {
          title: t('payroll.statement.rows.expense'),
          meta: [
            [categoryLabel(row.category), row.note].filter(Boolean).join(' · '),
            (row.remainingDue ?? 0) > 0.009
              ? t('payroll.statement.meta.expenseDue', { amount: money(row.remainingDue!) })
              : t('payroll.statement.meta.expenseDone'),
          ].filter(Boolean),
        };
      case 'cancellation':
        return {
          title:
            row.of === 'bonus'
              ? t('payroll.statement.rows.cancelBonus')
              : t('payroll.statement.rows.cancelPenalty'),
          meta: [
            row.note ?? '',
            row.reason ? t('payroll.statement.meta.reason', { reason: row.reason }) : '',
            row.by ? t('payroll.statement.meta.cancelledBy', { name: row.by }) : '',
          ].filter(Boolean),
        };
      case 'payout':
        return {
          title: t('payroll.statement.rows.payout'),
          meta: [
            row.paymentType === 'reimbursement'
              ? t('payroll.statement.meta.reimbursementPayout')
              : '',
            row.note ?? '',
            row.by ? t('payroll.statement.meta.by', { name: row.by }) : '',
          ].filter(Boolean),
        };
    }
  };

  /** Qator menyusi (⋯) — tor ekranda ham izoh to'liq kenglikda qolsin. */
  const rowMenu = (row: StatementRow) => {
    const items: { key: string; label: string; icon: ComponentType<{ className?: string }>; danger?: boolean; run: () => void }[] = [];
    if (row.kind === 'payout' && actions.onEditPayout) {
      items.push({ key: 'edit', label: t('common.actions.edit'), icon: Pencil, run: () => actions.onEditPayout!(row) });
    }
    if (row.kind === 'payout' && actions.onDeletePayout) {
      items.push({ key: 'del', label: t('common.actions.delete'), icon: Trash2, danger: true, run: () => actions.onDeletePayout!(row) });
    }
    if (row.kind === 'bonus' || row.kind === 'penalty') {
      // Qaysi amal ruxsat — SERVER aytadi (`removal`), ekran taxmin qilmaydi.
      if (row.removal === 'delete' && actions.onDeleteAdjustment) {
        items.push({ key: 'del', label: t('common.actions.delete'), icon: Trash2, danger: true, run: () => actions.onDeleteAdjustment!(row) });
      }
      if (row.removal === 'cancel' && actions.onCancelAdjustment) {
        items.push({ key: 'cancel', label: t('payroll.statement.actions.cancel'), icon: Undo2, danger: true, run: () => actions.onCancelAdjustment!(row) });
      }
    }
    return items;
  };

  // Oy hisobi TENGLAMA shaklida: raqamlar aynan tanlangan oyniki ekani
  // ko'rinsin. Ilgari ular hozirgi qoldiq ostida turardi va «bu faqat shu
  // oymi yoki hisobdagi pulmi?» degan savol tug'dirardi.
  const hasRowActions = !!(
    actions.onEditPayout ||
    actions.onDeletePayout ||
    actions.onDeleteAdjustment ||
    actions.onCancelAdjustment
  );
  const equation = summary.filter(
    (s) => s.key === 'earned' || statement.totals[s.key] > 0.009,
  );

  return (
    <div className="space-y-4">
      {/* Bitta javob: HOZIR qancha — barcha oylar bo'yicha. */}
      <div className="rounded-2xl border border-border/60 bg-card px-5 py-4 shadow-[var(--shadow-card)]">
        <p className="text-sm text-muted-foreground">
          {t(`payroll.receipt.${who}.${outcome}`)}
        </p>
        <p
          className={cn(
            'mt-1 text-3xl font-semibold tabular-nums tracking-tight',
            outcome === 'workerOwes' && 'text-red-600 dark:text-red-400',
          )}
        >
          {money(Math.abs(balance))}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {outcome === 'workerOwes'
            ? t(`payroll.receipt.${who}.workerOwesHint`)
            : t('payroll.statement.balanceHint')}
        </p>
      </div>

      {statement.pendingWork && statement.pendingWork.orders.length > 0 ? (
        <PendingWorkCard
          pending={statement.pendingWork}
          statusLabel={(st) => (orderStatus as Record<string, string>)[st] ?? st}
          links={orderLinks}
          selfView={selfView}
        />
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-3 border-b border-border/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-1 sm:justify-start">
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label={t('payroll.statement.prevMonth')}
              disabled={statement.month <= statement.firstMonth}
              onClick={() => onMonthChange(shiftMonth(current, -1))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span
              className={cn(
                'min-w-[8.5rem] text-center text-sm font-semibold',
                isFetching && 'opacity-60',
              )}
            >
              {monthLabel}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label={t('payroll.statement.nextMonth')}
              disabled={isCurrent}
              onClick={() => onMonthChange(shiftMonth(current, 1))}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          {/* Telefonda bitta suriladigan qator — ikki qatorga o'ralmasin. */}
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
            {STATEMENT_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  filter === f
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border/70 text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                {t(`payroll.statement.filters.${f}`)}
              </button>
            ))}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-border/50 bg-muted/20 px-4 py-3 text-sm sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-5">
          <EquationTerm label={t('payroll.statement.opening')} value={money(statement.opening)} muted />
          {equation.map((s) => (
            <EquationTerm
              key={s.key}
              label={t(`payroll.statement.totals.${s.key}`)}
              value={`${s.sign} ${money(statement.totals[s.key])}`}
              danger={s.key === 'penalty'}
            />
          ))}
          {Math.abs(cancelledNet) > 0.009 ? (
            <EquationTerm
              label={t('payroll.statement.totals.cancelled')}
              value={`${cancelledNet < 0 ? '−' : '+'} ${money(Math.abs(cancelledNet))}`}
            />
          ) : null}
          <EquationTerm
            label={isCurrent ? t('payroll.statement.now') : t('payroll.statement.closing')}
            value={`= ${money(statement.closing)}`}
            strong
          />
        </dl>

        {days.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            {filter === 'all'
              ? t('payroll.statement.empty')
              : t('payroll.statement.emptyFiltered')}
          </p>
        ) : (
          <div>
            {days.map((d, di) => (
              <section key={d.day} className={cn(di > 0 && 'border-t border-border/40')}>
                <div className="flex items-baseline justify-between gap-3 bg-muted/30 px-4 py-2">
                  <h3 className="text-xs font-semibold text-foreground/80">
                    {formatDate(d.day)}
                  </h3>
                  {filter === 'all' ? (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {t('payroll.statement.dayEnd', { amount: money(d.closing) })}
                    </span>
                  ) : null}
                </div>
                <ul className="divide-y divide-border/30">
                  {d.rows.map((row, i) => {
                    const Icon = ROW_ICON[row.kind];
                    const { title, meta } = rowText(row);
                    const effect = statementEffect(row);
                    const menu = rowMenu(row);
                    const canReimburse =
                      row.kind === 'expense' &&
                      (row.remainingDue ?? 0) > 0.009 &&
                      !!actions.onReimburse;
                    return (
                      <li
                        key={row.id ?? `${row.kind}-${i}`}
                        className="flex items-start gap-3 px-4 py-3"
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg',
                            ROW_TONE[row.kind],
                          )}
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <p className="text-sm font-medium">{title}</p>
                              {row.kind === 'penalty' && row.penaltyType ? (
                                <PenaltyTypeBadge type={row.penaltyType} />
                              ) : null}
                              {row.cancelledAt ? (
                                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                  {t('payroll.statement.cancelledBadge', {
                                    date: formatDate(row.cancelledAt),
                                  })}
                                </span>
                              ) : null}
                            </div>
                            <span
                              className={cn(
                                'shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums',
                                row.kind === 'penalty' && 'text-red-600 dark:text-red-400',
                                effect > 0 && 'text-emerald-700 dark:text-emerald-400',
                                // Bekor qilingan asl yozuv o'z kunida qoladi —
                                // hisobga kirgan, lekin keyin qaytarilgan.
                                row.cancelledAt && 'line-through opacity-60',
                              )}
                            >
                              {row.kind === 'bonus' && row.paidOut
                                ? money(row.amount)
                                : `${effect < 0 ? '−' : '+'} ${money(Math.abs(effect))}`}
                            </span>
                          </div>
                          {meta.length > 0 ? (
                            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                              {meta.join(' · ')}
                            </p>
                          ) : null}
                          {row.kind === 'work' && (row.orderRefs?.length ?? 0) > 0 ? (
                            <OrderChips refs={row.orderRefs!} links={orderLinks} />
                          ) : null}
                          {canReimburse ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="mt-2 h-7 px-2.5 text-xs"
                              onClick={() => actions.onReimburse!(row.remainingDue!)}
                            >
                              {t('payroll.statement.actions.reimburse')}
                            </Button>
                          ) : null}
                        </div>
                        {menu.length > 0 ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="-mr-2 -mt-1 size-8 shrink-0 text-muted-foreground"
                                aria-label={t('payroll.statement.actions.menu')}
                              >
                                <MoreVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {menu.map((item) => (
                                <DropdownMenuItem
                                  key={item.key}
                                  onClick={item.run}
                                  className={cn(item.danger && 'text-red-600 focus:text-red-600')}
                                >
                                  <item.icon className="size-4" />
                                  {item.label}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : hasRowActions ? (
                          // Menyusiz qatorda ham joy qoldiriladi — summalar bir ustunda tursin.
                          <span aria-hidden className="-mr-2 size-8 shrink-0" />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function EquationTerm({
  label,
  value,
  strong = false,
  muted = false,
  danger = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
  muted?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'whitespace-nowrap tabular-nums',
          strong ? 'font-semibold' : 'font-medium',
          muted && 'text-muted-foreground',
          danger && 'text-red-600 dark:text-red-400',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/** Ish qatori qaysi buyurtmalardan — «#17 · 30 000». */
function OrderChips({
  refs,
  links,
}: {
  refs: { id: string; number: number; amount: number }[];
  links: boolean;
}) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const LIMIT = 8;
  const shown = all ? refs : refs.slice(0, LIMIT);
  const chip =
    'inline-flex items-center gap-1 rounded-md bg-muted/70 px-1.5 py-0.5 text-[11px] tabular-nums text-foreground/80';
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {shown.map((r) => {
        const body = (
          <>
            <span className="font-medium">#{r.number}</span>
            <span className="text-muted-foreground">{money(r.amount)}</span>
          </>
        );
        return links ? (
          <Link key={r.id} to={`/orders/${r.id}`} className={cn(chip, 'hover:bg-muted')}>
            {body}
          </Link>
        ) : (
          <span key={r.id} className={chip}>
            {body}
          </span>
        );
      })}
      {refs.length > LIMIT && !all ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="text-[11px] font-medium text-primary hover:underline"
        >
          {t('payroll.statement.pending.more', { count: refs.length - LIMIT })}
        </button>
      ) : null}
    </div>
  );
}

/**
 * «Yakunlanishi kutilmoqda» — qilingan, lekin buyurtmasi hali yopilmagan ish.
 * Qoldiqqa KIRMAYDI (taxminiy): haq buyurtma yopilgan kuni tushadi. Ilgari
 * bu ish umuman ko'rinmasdi va xodim «bugun ishladim, hisobda yo'q» derdi.
 */
function PendingWorkCard({
  pending,
  statusLabel,
  links,
  selfView,
}: {
  pending: NonNullable<AccountStatement['pendingWork']>;
  statusLabel: (status: string) => string;
  links: boolean;
  selfView: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const LIMIT = 4;
  const rows = open ? pending.orders : pending.orders.slice(0, LIMIT);
  return (
    <div className="rounded-2xl border border-dashed border-amber-300/70 bg-amber-50/40 px-4 py-3 dark:border-amber-800/60 dark:bg-amber-950/15">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          <Hourglass className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium">{t('payroll.statement.pending.title')}</p>
            <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums">
              {t('payroll.statement.pending.estimate', { amount: money(pending.total) })}
            </span>
          </div>
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
            {selfView
              ? t('payroll.statement.pending.hintSelf')
              : t('payroll.statement.pending.hint')}
          </p>
          <ul className="mt-2 divide-y divide-amber-200/50 dark:divide-amber-900/40">
            {rows.map((o) => {
              const parts = [
                // «ish» — o'lcham o'zi aytib turibdi; haydovchi/operatorda nom kerak.
                ...o.parts
                  .filter((p) => p !== 'work')
                  .map((p) => t(`payroll.statement.pending.parts.${p}`)),
                o.sqm > 0 ? t('payroll.receipt.units.sqm', { n: formatNumber(o.sqm) }) : '',
                o.piece > 0 ? t('payroll.receipt.units.piece', { n: formatNumber(o.piece) }) : '',
                o.kg > 0 ? t('payroll.receipt.units.kg', { n: formatNumber(o.kg) }) : '',
              ].filter(Boolean);
              return (
                <li key={o.orderId} className="flex items-baseline justify-between gap-3 py-1.5">
                  <div className="min-w-0 text-xs">
                    {links ? (
                      <Link to={`/orders/${o.orderId}`} className="font-medium text-foreground hover:underline">
                        #{o.orderNumber}
                      </Link>
                    ) : (
                      <span className="font-medium text-foreground">#{o.orderNumber}</span>
                    )}
                    <span className="text-muted-foreground">
                      {' · '}
                      {statusLabel(o.status)}
                      {parts.length ? ` · ${parts.join(' · ')}` : ''}
                    </span>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                    {o.amount > 0 ? money(o.amount) : t('payroll.statement.pending.amountUnknown')}
                  </span>
                </li>
              );
            })}
          </ul>
          {pending.orders.length > LIMIT ? (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="mt-1 text-xs font-medium text-primary hover:underline"
            >
              {open
                ? t('payroll.statement.pending.less')
                : t('payroll.statement.pending.more', { count: pending.orders.length - LIMIT })}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
