import { Fragment, useState, type ComponentType, type ReactNode } from 'react';
import {
  Briefcase,
  Banknote,
  UserX,
  FileText,
  CircleCheck,
  FolderOpen,
  CircleAlert,
  UserRound,
  MessageSquareText,
  Tag,
  X,
  History,
  ChevronDown,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  Hourglass,
  Info,
  Gift,
  HandCoins,
  MoreVertical,
  Pencil,
  ReceiptText,
  Scale,
  Trash2,
  TriangleAlert,
  Undo2,
  Wallet,
} from 'lucide-react';
import {
  LoadingState,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AccountPlanCard } from '@/components/payroll/AccountPlanCard';
import { PeriodSwitcher } from '@/components/payroll/PeriodSwitcher';
import { WorkOrderCards } from '@/components/payroll/WorkOrderCards';
import { PayStructureBadge } from '@/components/payroll/PayStructureBadge';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PenaltyTypeBadge } from '@/components/finance/PenaltyTypeBadge';
import { Button } from '@/components/ui/button';
import { cn, formatMoney } from '@/lib/utils';
import { formatMonthYear } from '@/lib/format-date';
import { resources } from '@/i18n/resources';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  filterStatementDays,
  formatDayKeyRange,
  PERIOD_ALL,
  isAdvancePayout,
  scheduleHeadlineParts,
  periodColumns,
  sumColumns,
  type PeriodMonth,
  statementEffect,
  salaryBlocks,
  daysWithoutSalary,
  type AccountStatement,
  type BaseRateHistoryRow,
  type CompensationPlan,
  resolvePayStructure,
  type StatementFilter,
  type StatementRow,
  type StatementRowKind,
} from '@/modules/payroll';

/** Tiyin ko'chirmada ishlatilmaydi — butun so'm. */
const money = (v: number) => formatMoney(Math.round(v));

const ROW_ICON: Record<StatementRowKind, ComponentType<{ className?: string }>> = {
  work: Briefcase,
  salary: CalendarDays,
  daily: CalendarDays,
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
  daily: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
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
const ACCOUNT_TABS = ['statement', 'terms'] as const;
type AccountTab = (typeof ACCOUNT_TABS)[number];

export function AccountStatementView({
  statement,
  isFetching = false,
  onMonthChange,
  selfView = false,
  orderLinks = false,
  plan,
  baseRates,
  onEditPlan,
  actions = {},
}: {
  statement: AccountStatement | undefined;
  isFetching?: boolean;
  onMonthChange: (month: string) => void;
  selfView?: boolean;
  /** Buyurtma raqamlari havola bo'lsinmi (buyurtma sahifasini ocha oladiganlar). */
  orderLinks?: boolean;
  /** Maosh sharti — «Maosh sharti» tabida to'liq karta, qoldiq ostida xulosa. */
  plan?: CompensationPlan | null;
  /**
   * Asosiy tarif TARIXI — «nimadan nimaga va qachondan».
   *
   * Maoshi o'zgargan odamning birinchi savoli shu, lekin javob faqat
   * rahbarning tahrir oynasida bor edi: hisob sahifasida na o'zgarish,
   * na amal qilish sanasi ko'rinardi.
   */
  baseRates?: BaseRateHistoryRow[] | null;
  /** Rahbar: maosh shartini o'zgartirish oynasi. */
  onEditPlan?: () => void;
  actions?: StatementActions;
}) {
  const { t } = useTranslation();
  const { formatDate, formatDateAbsolute, locale } = useFormatDate();
  const { expenseCategories, orderStatus } = useLabels();
  const [filter, setFilter] = useState<StatementFilter>('all');
  // Bitta ekranda ma'lumot ko'payib ketgan edi: ko'chirma va maosh sharti
  // alohida tablarda. Qoldiq va maosh turi xulosasi esa har doim tepada.
  const [tab, setTab] = useUrlTabs('tab', ACCOUNT_TABS, 'statement');
  // Qatorlar YIG'ILGAN: kun ro'yxati qisqa turadi, tafsilot (ish haqi
  // jadvali, avans/jarima/xarajat ma'lumoti) faqat bosilganda ochiladi.
  const [openRows, setOpenRows] = useState<Set<string>>(() => new Set());
  const toggleRow = (key: string) =>
    setOpenRows((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (!statement) return <LoadingState />;

  const who = selfView ? 'self' : 'staff';
  // Oylikchi (to'lov kuni bor) — pul shu kungacha «beriladi» emas.
  const scheduledPayout = !!statement.payout && statement.payout.rhythm !== 'daily';
  const balance = statement.balance;
  const outcome =
    Math.abs(balance) < 0.01
      ? 'settled'
      : balance > 0
        ? 'companyOwes'
        : 'workerOwes';
  const isAllView = statement.month === PERIOD_ALL;
  const isCurrent = statement.month === statement.currentMonth;
  const months = resources[locale].date.months;
  // Oylik ulushlari kunlarda emas, oy boshidagi blokda (`salaryBlocks`).
  const days = daysWithoutSalary(filterStatementDays(statement.days, filter));
  const salary =
    filter === 'all' || filter === 'work' ? salaryBlocks(statement.days) : [];
  const categoryLabel = (value?: string) =>
    expenseCategories.find((c) => c.value === value)?.label ?? value ?? '';

  const summary: {
    key: 'salary' | 'earned' | 'bonus' | 'penalty' | 'expenses' | 'paid';
    sign: string;
  }[] = [
    { key: 'salary', sign: '+' },
    { key: 'earned', sign: '+' },
    { key: 'bonus', sign: '+' },
    { key: 'penalty', sign: '−' },
    { key: 'expenses', sign: '+' },
    { key: 'paid', sign: '−' },
  ];
  const cancelledNet = statement.totals.cancelled ?? 0;

  /**
   * Qator matni: `summary` — yopiq holatdagi BITTA qisqa izoh, `details` —
   * ochilganda yorliqli ro'yxat («Turi / Izoh / Bergan / Sabab»). Ilgari
   * hammasi «Avans | oylikdan ushlab qolinadi | Avans berdim | Bergan: …»
   * bo'lib bitta satrga tiqilardi va o'qib bo'lmasdi.
   */
  type Detail = { key: DetailKey; label: string; value: string };
  const rowText = (
    row: StatementRow,
  ): { title: string; summary: string; details: Detail[] } => {
    const d = (label: DetailKey, value: string | null | undefined): Detail[] =>
      value
        ? [
            {
              key: label,
              label: t(`payroll.statement.detail.${label}`),
              // Yorliqdan keyin qiymat bosh harf bilan («Xarajat qaytarildi»).
              value: value.charAt(0).toLocaleUpperCase() + value.slice(1),
            },
          ]
        : [];
    switch (row.kind) {
      case 'work': {
        const count = row.orderRefs?.length ?? 0;
        return {
          title: t('payroll.statement.work.title'),
          summary: count ? t('payroll.statement.work.closedOrders', { count }) : '',
          details: [],
        };
      }
      case 'salary':
        return { title: t('payroll.statement.rows.salary'), summary: '', details: [] };
      case 'daily':
        // Ishlagan KUN uchun — buyurtmaga bog'liq emas.
        return {
          title: t('payroll.statement.rows.daily'),
          summary: t('payroll.statement.meta.daily', { rate: money(row.dailyRate ?? row.amount) }),
          details: [],
        };
      case 'adjustment':
        return {
          title:
            row.reason === 'sealed'
              ? t('payroll.statement.rows.adjustmentSealed')
              : t('payroll.statement.rows.adjustmentOther'),
          summary: row.reason === 'sealed' ? t('payroll.statement.meta.sealed') : '',
          details: [],
        };
      case 'bonus':
        return {
          title: t('payroll.statement.rows.bonus'),
          summary: row.note ?? '',
          details: [
            ...d('note', row.note),
            ...d('payment', row.paidOut ? t('payroll.statement.meta.paidOut') : null),
          ],
        };
      case 'penalty':
        return {
          title: t('payroll.statement.rows.penalty'),
          summary: row.note ?? '',
          details: d('note', row.note),
        };
      case 'expense':
        return {
          title: t('payroll.statement.rows.expense'),
          summary: categoryLabel(row.category),
          details: [
            ...d('category', categoryLabel(row.category)),
            ...d('note', row.note),
            ...d(
              'status',
              (row.remainingDue ?? 0) > 0.009
                ? t('payroll.statement.meta.expenseDue', { amount: money(row.remainingDue!) })
                : t('payroll.statement.meta.expenseDone'),
            ),
          ],
        };
      case 'cancellation':
        return {
          title:
            row.of === 'bonus'
              ? t('payroll.statement.rows.cancelBonus')
              : t('payroll.statement.rows.cancelPenalty'),
          summary: row.reason ?? row.note ?? '',
          details: [
            ...d('original', row.note),
            ...d('reason', row.reason),
            ...d('cancelledBy', row.by),
          ],
        };
      case 'payout': {
        // Oylikchida to'lov kunidan oldin berilgan pul — AVANS (ishlab
        // topilgan pul emas, oylikdan ushlab qolinadi). Kunlikda avans yo'q.
        const advance = isAdvancePayout(row);
        // Xarajat qaytarish — sarlavhaning O'ZI: «Berildi» + kichik harfli
        // izoh «xarajat qaytarildi» pul nima uchun berilganini yashirardi.
        const title = advance
          ? t('payroll.statement.rows.advance')
          : row.paymentType === 'reimbursement'
            ? t('payroll.statement.rows.reimbursement')
            : t('payroll.statement.rows.payout');
        const kind = advance ? t('payroll.statement.rows.advanceMeta') : '';
        return {
          title,
          summary: row.note ?? kind,
          details: [...d('type', kind), ...d('note', row.note), ...d('by', row.by)],
        };
      }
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
    (s) =>
      statement.totals[s.key] > 0.009 ||
      // Hech narsa bo'lmasa ham «Ish haqi 0» — tenglama bo'sh qolmasin.
      (s.key === 'earned' && (statement.totals.salary ?? 0) <= 0.009),
  );





  return (
    <div className="space-y-4">
      {/* Tepada IKKI savolga javob: chapda — hozir qancha (barcha oylar);
          o'ngda — qanday maoshda va pul qachon. Ilgari maosh turi, ritm va
          keyingi kun bitta kulrang qatorga tizilib, o'qilmas edi. */}
      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--shadow-card)]">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <div className="px-5 py-5">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Wallet className="size-3.5" />
              </span>
              {outcome === 'companyOwes' && scheduledPayout && statement.payout?.nextDay
                ? t(`payroll.receipt.${who}.companyOwesOn`, {
                    date: formatDateAbsolute(statement.payout.nextDay),
                  })
                : t(`payroll.receipt.${who}.${outcome}`)}
            </p>
            <p
              className={cn(
                'mt-1 text-[2rem] font-semibold leading-tight tabular-nums tracking-tight',
                outcome === 'workerOwes' && 'text-red-600 dark:text-red-400',
              )}
            >
              {money(Math.abs(balance))}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {outcome === 'workerOwes'
                ? t(`payroll.receipt.${who}.workerOwesHint`)
                : scheduledPayout
                  ? t('payroll.statement.balanceHintScheduled')
                  : t('payroll.statement.balanceHint')}
            </p>
          </div>

          {plan || statement.payout ? (
            <div className="grid gap-2 border-t border-border/50 bg-muted/20 p-3 sm:grid-cols-3 lg:border-l lg:border-t-0">
              {plan ? (
                <HeroFact
                  icon={Briefcase}
                  tone="amber"
                  label={t('payroll.statement.hero.payType')}
                  action={
                    tab !== 'terms' ? (
                      <button
                        type="button"
                        onClick={() => setTab('terms')}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        {t('payroll.statement.tabs.termsLink')}
                      </button>
                    ) : null
                  }
                >
                  <PayStructureBadge
                    structure={resolvePayStructure({
                      wageType: plan.resolved.wageType,
                      workRatesEnabled:
                        (plan.resolved.workRatesEnabled ?? plan.workRatesEnabled) !== false,
                    })}
                  />
                </HeroFact>
              ) : null}
              {statement.payout ? (
                <HeroFact
                  icon={CalendarClock}
                  tone="sky"
                  label={t('payroll.statement.hero.schedule')}
                >
                  <PipeText
                    text={t(`compensationPlan.schedule.headline.${statement.payout.rhythm}`, {
                      weekday: t(`payrollSettings.weekday.${statement.payout.weekday ?? 1}`),
                      day: statement.payout.dayOfMonth ?? 5,
                    })}
                  />
                </HeroFact>
              ) : null}
              {statement.payout ? (
                <HeroFact
                  icon={CalendarCheck2}
                  tone="primary"
                  label={t('compensationPlan.schedule.next')}
                  accent={scheduledPayout}
                >
                  <p
                    className={cn(
                      'text-sm font-semibold tabular-nums leading-snug',
                      scheduledPayout && 'text-primary',
                    )}
                  >
                    {scheduledPayout && statement.payout.nextDay
                      ? formatDate(statement.payout.nextDay)
                      : t('payroll.statement.hero.anyDay')}
                  </p>
                </HeroFact>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className={segmentTabsShell}>
        <Tabs value={tab} onValueChange={(v) => setTab(v as AccountTab)}>
          {/* Ikki tab — telefonda ham yonma-yon (ustma-ust joy yeydi). */}
          <TabsList className={cn(segmentTabsList, 'flex-row')}>
            <TabsTrigger value="statement" className={segmentTabsTrigger}>
              {t('payroll.statement.tabs.statement')}
            </TabsTrigger>
            <TabsTrigger value="terms" className={segmentTabsTrigger}>
              {t('payroll.statement.tabs.terms')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {tab === 'terms' ? (
        <AccountPlanCard
          plan={plan}
          baseRates={baseRates}
          role={statement.role}
          payout={statement.payout}
          onEdit={onEditPlan}
        />
      ) : (
      <>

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
          {/* Ro'yxat sahifasi bilan BIR XIL tanlagich; «Hammasi» — tizim
              ochilgandan beri, har oy bitta qator. */}
          <PeriodSwitcher
            value={statement.month}
            firstMonth={statement.firstMonth}
            currentMonth={statement.currentMonth}
            onChange={onMonthChange}
            fetching={isFetching}
          />
          {/* Filtr endi oy kartochkasini bosish bilan tanlanadi — chiplar qatori
              (ikkinchi «Hammasi» bilan) sarlavhani siqib, chalkashtirardi. */}
          {!isAllView && filter !== 'all' ? (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="inline-flex items-center gap-1.5 self-start rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary sm:self-auto"
            >
              {t('payroll.statement.filterActive', {
                name: t(`payroll.statement.filters.${filter}`),
              })}
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>

        {isAllView ? (
          <MonthsTable
            months={statement.months ?? []}
            money={money}
            onOpen={onMonthChange}
          />
        ) : (
        <>
        {/* OY HISOBI — kartochkalar: oy boshida + … = oy oxirida. Ilgari bu
            kulrang tasmadagi mayda tenglama edi va ko'z unda to'xtamasdi.
            Kartochka bosilsa ro'yxat shu tur bo'yicha filtrlanadi. */}
        <div className="grid grid-cols-2 gap-2 border-b border-border/50 bg-muted/20 p-3 sm:grid-cols-3 sm:p-4 lg:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
          <MonthTile
            icon={History}
            tone="muted"
            label={t('payroll.statement.opening')}
            value={money(statement.opening)}
          />
          {equation.map((s) => (
            <MonthTile
              key={s.key}
              icon={TILE_ICON[s.key]}
              tone={s.key === 'penalty' ? 'red' : s.key === 'paid' ? 'violet' : s.key === 'bonus' ? 'amber' : 'emerald'}
              label={t(`payroll.statement.totals.${s.key}`)}
              value={`${s.sign} ${money(statement.totals[s.key])}`}
              active={filter === TILE_FILTER[s.key]}
              onClick={() =>
                setFilter(filter === TILE_FILTER[s.key] ? 'all' : TILE_FILTER[s.key])
              }
            />
          ))}
          {Math.abs(cancelledNet) > 0.009 ? (
            <MonthTile
              icon={Undo2}
              tone="muted"
              label={t('payroll.statement.totals.cancelled')}
              value={`${cancelledNet < 0 ? '−' : '+'} ${money(Math.abs(cancelledNet))}`}
            />
          ) : null}
          <MonthTile
            icon={Wallet}
            tone="primary"
            strong
            label={isCurrent ? t('payroll.statement.now') : t('payroll.statement.closing')}
            value={money(statement.closing)}
            onClick={filter !== 'all' ? () => setFilter('all') : undefined}
          />
        </div>

        {salary.map((b) => (
          // Oylik — kundan emas, oy bo'yicha: bitta blok, «har kuni qo'shiladi».
          <div
            key={`${b.from}-${b.to}`}
            className="flex items-start gap-3 border-b border-border/40 px-4 py-3"
          >
            <span className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg', ROW_TONE.salary)}>
              <CalendarDays className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium">{t('payroll.statement.rows.salary')}</p>
                <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  + {money(b.amount)}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                {t('payroll.statement.salaryBlock.meta', {
                  range: formatDayKeyRange(b.from, b.to, months, locale === 'en'),
                  days: b.days,
                  perDay: money(b.days > 0 ? b.amount / b.days : 0),
                  rate: money(b.rate),
                })}
              </p>
              <p className="text-xs leading-snug text-muted-foreground">
                {t('payroll.statement.salaryBlock.hint')}
              </p>
            </div>
            {hasRowActions ? <span aria-hidden className="-mr-2 size-8 shrink-0" /> : null}
          </div>
        ))}

        {days.length === 0 && salary.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            {filter === 'all'
              ? t('payroll.statement.empty')
              : t('payroll.statement.emptyFiltered')}
          </p>
        ) : (
          <div>
            {days.map((d, di) => (
              <section key={d.day} className={cn(di > 0 && 'border-t border-border/40')}>
                {/* Telefonda sana va kun natijasi BIR qatorga sig'masdi:
                    «13 sentabr 2026» ikkiga bo'linib, summalar qisilardi.
                    Tor ekranda natija sana OSTIDA turadi. */}
                <div className="flex flex-col gap-0.5 border-b border-border/40 bg-muted/30 px-3 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3 sm:px-4">
                  <h3 className="whitespace-nowrap text-sm font-semibold">
                    {formatDate(d.day)}
                  </h3>
                  {filter === 'all' ? (
                    // Kunning natijasi va kun oxiridagi qoldiq — «bugun nima bo'ldi?».
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
                      {(() => {
                        const net = d.rows.reduce((sum, r) => sum + statementEffect(r), 0);
                        return Math.abs(net) > 0.009 ? (
                          <span
                            className={cn(
                              'font-semibold',
                              net > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400',
                            )}
                          >
                            {net > 0 ? '+' : '−'} {money(Math.abs(net))}
                          </span>
                        ) : null;
                      })()}
                      <span aria-hidden className="text-muted-foreground/50">|</span>
                      <span>{t('payroll.statement.dayEnd', { amount: money(d.closing) })}</span>
                    </span>
                  ) : null}
                </div>
                <ul className="divide-y divide-border/30">
                  {d.rows.map((row, i) => {
                    const Icon = ROW_ICON[row.kind];
                    const { title, summary, details } = rowText(row);
                    const rowKey = row.id ?? `${d.day}-${row.kind}-${i}`;
                    // Ochiladi: ish haqi (jadval) yoki bitta izohdan ko'p ma'lumot.
                    const expandable =
                      (row.kind === 'work' && (row.orderRefs?.length ?? 0) > 0) ||
                      details.length > 1 ||
                      details.some((x) => x.value !== summary) ||
                      // Uzun izoh yopiq holda kesiladi — to'liq o'qish uchun ochiladi.
                      summary.length > 70;
                    const isOpen = expandable && openRows.has(rowKey);
                    // Tanada izohning o'zi takrorlanmaydi — u sarlavhada turadi.
                    const bodyDetails = details.filter(
                      (x) => x.value.toLowerCase() !== summary.toLowerCase(),
                    );
                    const hasBody =
                      row.kind === 'work' ? (row.orderRefs?.length ?? 0) > 0 : bodyDetails.length > 0;
                    const effect = statementEffect(row);
                    const menu = rowMenu(row);
                    const canReimburse =
                      row.kind === 'expense' &&
                      (row.remainingDue ?? 0) > 0.009 &&
                      !!actions.onReimburse;
                    return (
                      <li
                        key={row.id ?? `${row.kind}-${i}`}
                        aria-expanded={expandable ? isOpen : undefined}
                        // Ochiq qator JOYIDA ochiladi: tepasi sarlavha (bosilsa
                        // yopiladi), ostida to'liq kenglikda tana — alohida
                        // karta emas (foydalanuvchi: «card qilib qisma»).
                      >
                      <div>
                      <div
                        className={cn(
                          'flex items-center gap-3 px-3 py-3 sm:px-4',
                          expandable && 'cursor-pointer transition-colors',
                          expandable && !isOpen && 'hover:bg-primary/[0.035]',
                          isOpen && 'bg-primary/[0.035]',
                        )}
                        onClick={expandable ? () => toggleRow(rowKey) : undefined}
                      >
                        <span
                          className={cn(
                            'flex size-7 shrink-0 items-center justify-center rounded-lg',
                            ROW_TONE[row.kind],
                          )}
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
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
                          {/* Sarlavha ochilganda O'ZGARMAYDI — izoh yo'qolsa qator
                              sakrab, ikonka bilan nom bir chiziqdan chiqib ketardi.
                              Takrorlanmaslik uchun izoh tanadan chiqariladi. */}
                          {summary ? (
                            <p
                              className={cn(
                                'mt-0.5 text-xs leading-snug text-muted-foreground',
                                // Ochiqda uzun izoh to'liq o'qiladi.
                                isOpen ? 'break-words' : 'truncate',
                              )}
                            >
                              {summary}
                            </p>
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
                        {/* Summa — QATOR o'rtasida (ikkala matn qatoriga
                            nisbatan), sarlavha bilan bir chiziqda emas: izohli
                            qatorda u tepaga yopishib turardi. */}
                        <span
                          className={cn(
                            'shrink-0 whitespace-nowrap text-right text-sm font-semibold tabular-nums',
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
                          {expandable ? (
                            <ChevronDown
                              className={cn(
                                'ml-1.5 inline size-4 align-[-3px] text-muted-foreground transition-transform',
                                isOpen && 'rotate-180',
                              )}
                              aria-hidden
                            />
                          ) : null}
                        </span>
                        {menu.length > 0 ? (
                          <div onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="-mr-2 size-8 shrink-0 text-muted-foreground"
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
                          </div>
                        ) : hasRowActions ? (
                          // Menyusiz qatorda ham joy qoldiriladi — summalar bir ustunda tursin.
                          <span aria-hidden className="-mr-2 size-8 shrink-0" />
                        ) : null}
                      </div>
                      {isOpen && hasBody ? (
                        // TANA — sarlavhadan chiziq bilan ajratilgan.
                        <div className="border-t border-dashed border-border/60 bg-primary/[0.035] px-3 py-3 sm:px-4">
                          {isOpen && row.kind !== 'work' ? (
                            // Tafsilot — ketma-ket qatorlar: ikonka · yorliq · qiymat.
                            // Ikonka ustuni sarlavha ikonkasi kengligida (w-7), ya'ni
                            // ikonkalar uning ostida, yorliqlar esa nom ostida turadi.
                            <dl className="grid grid-cols-[1.75rem_max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
                              {bodyDetails.map((x) => {
                                  const DIcon = DETAIL_ICON[x.key];
                                  return (
                                    <Fragment key={x.key}>
                                      <DIcon
                                        className="size-4 justify-self-center text-muted-foreground"
                                        aria-hidden
                                      />
                                      <dt className="pr-3 text-muted-foreground">{x.label}</dt>
                                      <dd className="break-words font-medium text-foreground">
                                        {x.value}
                                      </dd>
                                    </Fragment>
                                  );
                                })}
                            </dl>
                          ) : null}

                          {row.kind === 'work' && isOpen ? (
                            // Ochilganda HAMMA tafsilot shu yerda — alohida oyna kerak emas.
                            <WorkOrderCards orders={row.orderRefs ?? []} links={orderLinks} />
                          ) : null}
                        </div>
                      ) : null}
                      </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
        </>
        )}
      </div>
      </>
      )}
    </div>
  );
}

type DetailKey =
  | 'type'
  | 'note'
  | 'by'
  | 'reason'
  | 'category'
  | 'status'
  | 'original'
  | 'cancelledBy'
  | 'payment';

const DETAIL_ICON: Record<DetailKey, ComponentType<{ className?: string }>> = {
  type: Tag,
  note: MessageSquareText,
  by: UserRound,
  reason: CircleAlert,
  category: FolderOpen,
  status: CircleCheck,
  original: FileText,
  cancelledBy: UserX,
  payment: Banknote,
};

const TILE_ICON = {
  salary: CalendarDays,
  earned: Briefcase,
  bonus: Gift,
  penalty: TriangleAlert,
  expenses: ReceiptText,
  paid: HandCoins,
} as const;

/** Oy kartochkasi qaysi filtrni yoqadi (oklad va ish haqi — «Ish»). */
const TILE_FILTER: Record<keyof typeof TILE_ICON, StatementFilter> = {
  salary: 'work',
  earned: 'work',
  bonus: 'bonus',
  penalty: 'penalty',
  expenses: 'expense',
  paid: 'payout',
};

const TILE_TONE = {
  muted: 'bg-muted text-muted-foreground',
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  red: 'bg-red-500/15 text-red-600 dark:text-red-400',
  violet: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  primary: 'bg-primary/15 text-primary',
} as const;

function MonthTile({
  icon: Icon,
  tone,
  label,
  value,
  strong = false,
  active = false,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>;
  tone: keyof typeof TILE_TONE;
  label: string;
  value: string;
  strong?: boolean;
  active?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors',
        strong ? 'border-primary/35 bg-primary/5' : 'border-border/60',
        onClick && 'hover:border-primary/40 hover:bg-primary/5',
        active && 'border-primary ring-1 ring-primary/40',
      )}
    >
      <span className="flex items-center gap-1.5">
        <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md', TILE_TONE[tone])}>
          <Icon className="size-3.5" />
        </span>
        <span className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
      </span>
      <span
        className={cn(
          'truncate tabular-nums',
          strong ? 'text-base font-bold text-primary' : 'text-sm font-semibold',
          tone === 'red' && 'text-red-600 dark:text-red-400',
        )}
      >
        {value}
      </span>
    </Tag>
  );
}

/**
 * Ish qatori tarkibi: kunlik haq va har bir yopilgan buyurtmada NIMA
 * qilingan — «#2 · Yuvish: Gilam yuvish 12 m² … 15 000». Ilgari faqat
 * «Ish · 18 m² · 2 dona» turardi va xodim yuvdimi, qadoqladimi — bilinmasdi.
 */
/**
 * Ish haqi qatori ostidagi buyurtmalar — qilingan ish va summa:
 * «#2 · Yuvish: Gilam yuvish 6 m² … 15 000». Tafsilot — «Batafsil» tugmasida.
 */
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
  // Yig'ilgan: sarlavha — son va taxminiy summa; ochilganda — jadval
  // (ish haqi qatori bilan bir xil). Ilgari uzun qatorlar sahifani to'ldirib,
  // tafsilot uchun yana oyna ochish kerak edi.
  const [open, setOpen] = useState(false);
  const count = pending.orders.length;
  return (
    // Oddiy karta (hisob kartalari bilan bir xil), sariq faqat ikonkada va
    // chipda: qilingan ish — normal holat, ogohlantirish emas. Ilgari uzuq
    // sariq ramka va bir satrga tiqilgan uzun izoh uni muammo qilib ko'rsatardi.
    <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          'flex w-full items-center gap-3 px-3 py-3.5 text-left transition-colors sm:px-4',
          open ? 'bg-muted/30' : 'hover:bg-muted/30',
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 sm:size-10">
          <Hourglass className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-semibold">{t('payroll.statement.pending.title')}</span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              {t('payroll.statement.pending.orders', { count })}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {selfView
              ? t('payroll.statement.pending.subtitleSelf')
              : t('payroll.statement.pending.subtitle')}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="text-base font-semibold tabular-nums text-foreground">
            ≈ {money(pending.total)}
          </span>
          <span className="hidden text-[11px] text-muted-foreground sm:block">
            {t('payroll.statement.pending.amountNote')}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>
      {open ? (
        // To'liq izoh — faqat ochilganda: yopiq sarlavhada u bitta satrga
        // tiqilib, asosiy ma'lumotni (son va summa) ko'mib tashlardi.
        <div className="space-y-2 border-t border-border/50 p-2 sm:p-3">
          <p className="flex items-start gap-2 rounded-lg bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/25 dark:text-amber-200">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {selfView ? t('payroll.statement.pending.hintSelf') : t('payroll.statement.pending.hint')}
          </p>
          <WorkOrderCards
            orders={pending.orders}
            links={links}
            statusLabel={statusLabel}
            footerLabel={t('payroll.statement.pending.count', { count })}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * «Hammasi» — tizim ochilgandan beri har oy bitta qator, yangisi tepada.
 * Ustunlar ro'yxat sahifasi bilan BIR XIL (`periodColumns`): oy boshi +
 * ishlab topdi + mukofot − jarima + xarajat − berildi = oy oxiri, va har
 * oyning oxiri keyingisining boshi. Oy bosilsa — o'sha oyning kunlari.
 */
function MonthsTable({
  months,
  money,
  onOpen,
}: {
  months: PeriodMonth[];
  money: (v: number) => string;
  onOpen: (month: string) => void;
}) {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const rows = months.map((m) => ({ month: m.month, c: periodColumns(m) }));
  const withExpenses = rows.some((r) => r.c.expenses > 0.009);
  const total = sumColumns(rows.map((r) => r.c));
  const cell = (v: number, sign?: '+' | '−') =>
    Math.abs(v) < 0.01 ? '—' : `${sign && v > 0 ? `${sign} ` : sign && v < 0 ? (sign === '+' ? '− ' : '+ ') : ''}${money(Math.abs(v))}`;
  const head = 'px-3 py-2 text-right text-xs font-medium text-muted-foreground';
  const num = 'px-3 py-2.5 text-right tabular-nums whitespace-nowrap';
  return (
    <div>
      <div className="border-b border-border/50 bg-muted/20 px-4 py-3">
        <p className="text-sm font-medium">{t('payroll.statement.months.title')}</p>
        <p className="text-xs text-muted-foreground">{t('payroll.statement.months.hint')}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/50">
              <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                {t('payroll.statement.months.month')}
              </th>
              <th className={head}>{t('payroll.accounts.period.opening')}</th>
              <th className={head}>{t('payroll.accounts.period.earned')}</th>
              <th className={head}>{t('payroll.accounts.period.bonus')}</th>
              <th className={head}>{t('payroll.accounts.period.penalty')}</th>
              {withExpenses ? <th className={head}>{t('payroll.accounts.period.expenses')}</th> : null}
              <th className={head}>{t('payroll.accounts.period.paid')}</th>
              <th className={cn(head, 'pr-4')}>{t('payroll.accounts.period.closing')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ month, c }) => {
              const [y, m] = month.split('-').map(Number);
              return (
                <tr
                  key={month}
                  onClick={() => onOpen(month)}
                  className="cursor-pointer border-b border-border/30 transition-colors hover:bg-muted/30"
                >
                  <td className="px-4 py-2.5 font-medium text-primary">
                    {formatMonthYear(y!, m! - 1, locale)}
                  </td>
                  <td className={cn(num, 'text-muted-foreground')}>{cell(c.opening)}</td>
                  <td className={num}>{cell(c.earned, '+')}</td>
                  <td className={cn(num, 'text-emerald-700 dark:text-emerald-400')}>{cell(c.bonus, '+')}</td>
                  <td className={cn(num, 'text-red-600 dark:text-red-400')}>{cell(c.penalty, '−')}</td>
                  {withExpenses ? <td className={num}>{cell(c.expenses, '+')}</td> : null}
                  <td className={cn(num, 'text-muted-foreground')}>{cell(c.paid, '−')}</td>
                  <td className={cn(num, 'pr-4 font-semibold')}>{money(c.closing)}</td>
                </tr>
              );
            })}
            {rows.length > 1 ? (
              <tr className="bg-muted/30 font-medium">
                <td className="px-4 py-2.5">{t('payroll.statement.months.total')}</td>
                <td className={num} />
                <td className={num}>{cell(total.earned, '+')}</td>
                <td className={num}>{cell(total.bonus, '+')}</td>
                <td className={num}>{cell(total.penalty, '−')}</td>
                {withExpenses ? <td className={num}>{cell(total.expenses, '+')}</td> : null}
                <td className={num}>{cell(total.paid, '−')}</td>
                <td className={cn(num, 'pr-4 font-semibold')}>{money(rows[0]!.c.closing)}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const HERO_TONE = {
  amber: 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  sky: 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  primary: 'bg-primary/15 text-primary',
} as const;

/** Tepadagi kartochka: ikonka + yorliq, ostida qiymat (maosh turi, jadval, keyingi to'lov). */
function HeroFact({
  icon: Icon,
  tone,
  label,
  action,
  accent = false,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  tone: keyof typeof HERO_TONE;
  label: string;
  action?: ReactNode;
  accent?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        // Yorliq TEPADA, qiymat PASTDA — uchala kartochkada qiymatlar bitta
        // chiziqda turadi (baland kartochkada ham).
        'flex min-h-[5.5rem] min-w-0 flex-col justify-between gap-3 rounded-xl border bg-card px-3.5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]',
        accent ? 'border-primary/35 bg-primary/5' : 'border-border/60',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg', HERO_TONE[tone])}>
            <Icon className="size-3.5" />
          </span>
          <p className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
        </div>
        {action}
      </div>
      <div className="mt-auto min-w-0">{children}</div>
    </div>
  );
}

/**
 * «Har hafta | dushanba» — BIRINCHI qism qalin qator, qolgani ostida
 * so'nik qator. Ilgari ikkalasi bitta qatorda «|» bilan turardi va tor
 * kartochkada ajratgich yangi qator BOSHIDA qolib ketardi («| Har oyning
 * 5-sanasi»), ya'ni o'qishga xalaqit berardi.
 */
function PipeText({ text }: { text: string }) {
  const { head, rest } = scheduleHeadlineParts(text);
  return (
    <div className="min-w-0">
      <p className="break-words text-sm font-semibold leading-snug">{head}</p>
      {rest ? (
        <p className="mt-0.5 break-words text-xs leading-snug text-muted-foreground">
          {rest}
        </p>
      ) : null}
    </div>
  );
}
