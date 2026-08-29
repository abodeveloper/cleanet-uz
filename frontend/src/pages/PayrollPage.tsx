import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  CheckCircle2,
  TriangleAlert,
  Users,
  Coins,
  TrendingUp,
  UsersRound,
  RotateCcw,
  Printer,
  FileText,
  HandCoins,
  ChevronRight,
  Gift,
  UserRound,
  Calculator,
  ListChecks,
  Info,
} from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { PageHeader, ConfirmDialog, ListToolbar } from '@/components/common';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { Pagination } from '@/modules/pagination/components/Pagination';
import { DEFAULT_PAGE_SIZE } from '@/api/types';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  usePayrollPreview,
  useFinalizePayroll,
  usePayrollList,
  usePayroll,
  useVoidPayroll,
  useEmployeeAccounts,
  type PayrollListItem,
  type PayrollScope,
} from '@/modules/payroll';
import { cn, formatMoney } from '@/lib/utils';
import {
  printPayrollPayslips,
  printPayrollRegister,
} from '@/lib/payroll-payslip-print';
import { appToast } from '@/lib/app-toast';
import { useTranslation, useFormatDate } from '@/i18n';
import { translate } from '@/i18n/translate';
import { useLabels } from '@/i18n/useLabels';
import { useAuthStore } from '@/stores/auth-store';
import { CsvExportButton } from '@/components/common/CsvExportButton';
import { WorkerPayBreakdownDialog } from '@/components/payroll/WorkerPayBreakdownDialog';

type CloseMode = PayrollScope;

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function addDaysIso(isoDate: string, days: number) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

function payrollScope(p: PayrollListItem): PayrollScope {
  return p.scope ?? 'period';
}

/** Oxirgi kompaniya davri yopilgan kunning ertasidan → bugun. Yakka yopishlar hisobga olinmaydi. */
function suggestOpenPeriod(list: PayrollListItem[]): {
  from: string;
  to: string;
} | null {
  const ends = list
    .filter((p) => p.status === 'finalized' && payrollScope(p) === 'period')
    .map((p) => p.periodTo.slice(0, 10))
    .sort();
  const to = today();
  if (!ends.length) {
    return { from: monthStart(), to };
  }
  const from = addDaysIso(ends[ends.length - 1]!, 1);
  if (from > to) return null;
  return { from, to };
}

function datesOverlap(
  fromDate: string,
  toDate: string,
  periodFrom: string,
  periodTo: string,
) {
  const pf = periodFrom.slice(0, 10);
  const pt = periodTo.slice(0, 10);
  return pf <= toDate && pt >= fromDate;
}

export function PayrollPage() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { roles } = useLabels();
  const [closeMode, setCloseMode] = useState<CloseMode>('period');
  const [workerId, setWorkerId] = useState('');
  const [fromDate, setFromDate] = useState(monthStart());
  const [toDate, setToDate] = useState(today());
  const datesTouched = useRef(false);
  const autoApplied = useRef(false);
  const [openPayrollId, setOpenPayrollId] = useState<string | null>(null);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [detailWorker, setDetailWorker] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const fromIso = fromDate ? `${fromDate}T00:00:00` : '';
  const toIso = toDate ? `${toDate}T23:59:59` : '';
  const isWorkerMode = closeMode === 'worker';
  const previewWorkerId = isWorkerMode ? workerId || undefined : undefined;
  const previewEnabled =
    !!fromIso && !!toIso && (!isWorkerMode || !!workerId);

  const preview = usePayrollPreview(
    fromIso,
    toIso,
    previewEnabled,
    previewWorkerId,
  );
  const finalize = useFinalizePayroll();
  const list = usePayrollList();
  const accounts = useEmployeeAccounts();

  const workerOptions = useMemo(() => {
    const rows = accounts.data?.rows ?? [];
    return [...rows].sort((a, b) =>
      a.workerName.localeCompare(b.workerName, 'uz'),
    );
  }, [accounts.data?.rows]);

  const selectedWorkerName =
    workerOptions.find((w) => w.workerId === workerId)?.workerName ?? '';

  const rows = preview.data?.rows ?? [];
  const hasRows = rows.length > 0;
  const total = Number(preview.data?.total ?? 0);
  const zeroTotal = hasRows && total <= 0;
  const baseTotal = rows.reduce((s, r) => s + Number(r.baseAmount), 0);
  const varTotal = rows.reduce((s, r) => s + Number(r.variableAmount), 0);
  const bonusTotal = rows.reduce((s, r) => s + Number(r.bonusAmount ?? 0), 0);
  const penaltyTotal = rows.reduce((s, r) => s + Number(r.penaltyAmount ?? 0), 0);

  const [historySearch, setHistorySearch] = useState('');
  const debouncedHistorySearch = useDebouncedValue(historySearch, 250);
  const [historyStatus, setHistoryStatus] = useState<'finalized' | 'voided' | ''>(
    '',
  );
  const [historyScope, setHistoryScope] = useState<PayrollScope | ''>('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLimit, setHistoryLimit] = useState(DEFAULT_PAGE_SIZE);

  const listRows = useMemo(() => list.data ?? [], [list.data]);
  const suggested = useMemo(() => suggestOpenPeriod(listRows), [listRows]);

  const filteredHistory = useMemo(() => {
    const q = debouncedHistorySearch.trim().toLowerCase();
    return listRows.filter((p) => {
      if (historyStatus && p.status !== historyStatus) return false;
      if (historyScope && payrollScope(p) !== historyScope) return false;
      if (!q) return true;
      const names = (p.workerNames ?? []).join(' ').toLowerCase();
      const by = (p.createdByName ?? '').toLowerCase();
      const from = String(p.periodFrom).slice(0, 10);
      const to = String(p.periodTo).slice(0, 10);
      return (
        names.includes(q) ||
        by.includes(q) ||
        from.includes(q) ||
        to.includes(q)
      );
    });
  }, [listRows, debouncedHistorySearch, historyStatus, historyScope]);

  const historyTotalPages = Math.max(
    1,
    Math.ceil(filteredHistory.length / historyLimit),
  );
  const safeHistoryPage = Math.min(historyPage, historyTotalPages);
  const pagedHistory = filteredHistory.slice(
    (safeHistoryPage - 1) * historyLimit,
    safeHistoryPage * historyLimit,
  );
  const historyMeta = {
    total: filteredHistory.length,
    page: safeHistoryPage,
    limit: historyLimit,
    totalPages: historyTotalPages,
    hasNextPage: safeHistoryPage < historyTotalPages,
    hasPrevPage: safeHistoryPage > 1,
  };
  const historyFiltersActive =
    !!historySearch.trim() || !!historyStatus || !!historyScope;

  const resetHistoryFilters = () => {
    setHistorySearch('');
    setHistoryStatus('');
    setHistoryScope('');
    setHistoryPage(1);
  };

  // Birinchi yuklashda: agar default oy yopilgan davr bilan kesishsa — ochiq
  // davrga o'tkazamiz. Ro'yxat kelgan paytda bir marta, render davomida
  // (effektda emas: aks holda sana bir zumga eski qiymatda ko'rinib ketadi).
  useOnValueChange(list.data, (rows) => {
    if (!rows || autoApplied.current || datesTouched.current) return;
    autoApplied.current = true;
    const next = suggestOpenPeriod(rows);
    if (!next) return;
    const overlapsDefault = rows.some((p) => {
      if (p.status !== 'finalized' || payrollScope(p) !== 'period') return false;
      return datesOverlap(fromDate, toDate, p.periodFrom, p.periodTo);
    });
    if (overlapsDefault) {
      setFromDate(next.from);
      setToDate(next.to);
    }
  });

  const setFromTouched = (value: string) => {
    datesTouched.current = true;
    setFromDate(value);
  };
  const setToTouched = (value: string) => {
    datesTouched.current = true;
    setToDate(value);
  };

  const applySuggestedPeriod = () => {
    if (!suggested) return;
    datesTouched.current = true;
    setFromDate(suggested.from);
    setToDate(suggested.to);
  };

  const handleFinalize = async () => {
    await finalize.mutateAsync({
      from: fromIso,
      to: toIso,
      workerId: isWorkerMode ? workerId : undefined,
    });
    setFinalizeOpen(false);
    if (isWorkerMode) {
      // Yakka yopishdan keyin sanalarni saqlaymiz — boshqa xodim uchun qulay.
      return;
    }
    // Yopilgach keyingi ochiq oralig‘ga o'tkazamiz.
    const nextFrom = addDaysIso(toDate, 1);
    const nextTo = today();
    datesTouched.current = true;
    if (nextFrom <= nextTo) {
      setFromDate(nextFrom);
      setToDate(nextTo);
    }
  };

  // Davr: faqat PERIOD yopishlar. Yakka: shu xodimni qamragan yopish.
  const overlap = useMemo(() => {
    return listRows.find((p) => {
      if (p.status !== 'finalized') return false;
      if (!datesOverlap(fromDate, toDate, p.periodFrom, p.periodTo)) {
        return false;
      }
      const scope = payrollScope(p);
      if (!isWorkerMode) {
        return scope === 'period';
      }
      if (!workerId) return false;
      if (scope === 'period') return true;
      return (p.workerIds ?? []).includes(workerId);
    });
  }, [listRows, fromDate, toDate, isWorkerMode, workerId]);

  // Yakka: kesishma + haq yo‘q → blok. Qisman ochiq kunlar bo‘lsa (hasRows) — ruxsat.
  const showOverlapWarn = isWorkerMode
    ? !!overlap && !hasRows
    : !!overlap;

  const nothingLeftToClose =
    !suggested &&
    listRows.some(
      (p) => p.status === 'finalized' && payrollScope(p) === 'period',
    );

  const finalizeDisabled =
    finalize.isPending ||
    zeroTotal ||
    !hasRows ||
    (isWorkerMode && !workerId) ||
    showOverlapWarn;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('payroll.title')}
        description={t('payroll.description')}
        icon={Wallet}
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/payroll/accounts">
                <HandCoins className="size-4" />
                {t('nav.employeeAccounts')}
              </Link>
            </Button>
            <CsvExportButton
              filename={`oylik-${fromDate}-${toDate}`}
              title="Oylik hisob-kitob"
              from={fromDate}
              to={toDate}
              headers={[
                'Xodim',
                'Rol',
                'Asosiy oylik',
                'Ish bo‘yicha haq',
                'Mukofot',
                'Qayta yuvish',
                'Jami',
              ]}
              rows={rows.map((row) => ({
                Xodim: row.workerName,
                Rol: roles[row.role] ?? row.role,
                'Asosiy oylik': row.baseAmount,
                'Ish bo‘yicha haq': row.variableAmount,
                Mukofot: row.bonusAmount ?? '0',
                'Qayta yuvish': row.penaltyAmount ?? '0',
                Jami: row.earned,
              }))}
            />
          </div>
        }
      />

      <div className="flex gap-3 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-3 text-sm text-sky-950 dark:text-sky-100">
        <Info className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium leading-snug">
            {t('payroll.completedOnlyTitle')}
          </p>
          <p className="text-xs leading-relaxed opacity-90">
            {t('payroll.completedOnlyRule')}
          </p>
        </div>
      </div>

      {/* Yo‘riqnoma */}
      <div className="overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-primary/[0.08] via-card to-primary/[0.04] shadow-[var(--shadow-card)]">
        <div className="border-b border-border/40 px-4 py-3 sm:px-5">
          <p className="text-sm font-medium tracking-tight">
            {t('payroll.guide.title')}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t('payroll.guide.subtitle')}
          </p>
        </div>
        <div className="grid gap-0 sm:grid-cols-3">
          {(
            [
              {
                n: '1',
                icon: Calculator,
                title: t('payroll.guide.step1Title'),
                body: t('payroll.guide.step1Body'),
              },
              {
                n: '2',
                icon: ListChecks,
                title: t('payroll.guide.step2Title'),
                body: t('payroll.guide.step2Body'),
              },
              {
                n: '3',
                icon: HandCoins,
                title: t('payroll.guide.step3Title'),
                body: t('payroll.guide.step3Body'),
                link: '/payroll/accounts' as const,
              },
            ] as const
          ).map((step, i) => {
            const Icon = step.icon;
            const inner = (
              <>
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/10">
                  <Icon className="size-4" strokeWidth={2} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="flex size-5 items-center justify-center rounded-full bg-foreground/90 text-[10px] font-semibold text-background">
                      {step.n}
                    </span>
                    <p className="text-sm font-medium leading-none">
                      {step.title}
                    </p>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </div>
                {'link' in step && step.link ? (
                  <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground/70 transition group-hover:translate-x-0.5 group-hover:text-primary" />
                ) : null}
              </>
            );
            const className = cn(
              'group flex items-start gap-3 px-4 py-4 sm:px-5',
              i > 0 && 'border-t border-border/40 sm:border-t-0 sm:border-l',
              'link' in step && step.link
                ? 'transition-colors hover:bg-primary/[0.04]'
                : null,
            );
            if ('link' in step && step.link) {
              return (
                <Link key={step.n} to={step.link} className={className}>
                  {inner}
                </Link>
              );
            }
            return (
              <div key={step.n} className={className}>
                {inner}
              </div>
            );
          })}
        </div>
      </div>

      {/* Davr / yakka yopish */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t('payroll.close.title')}</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('payroll.close.chooseMode')}
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setCloseMode('period')}
              className={cn(
                'rounded-xl border p-4 text-left transition',
                closeMode === 'period'
                  ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/30'
                  : 'border-border/70 bg-muted/20 hover:border-border hover:bg-muted/40',
              )}
            >
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl',
                    closeMode === 'period'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  <UsersRound className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold tracking-tight">
                      {t('payroll.close.modePeriod')}
                    </p>
                    <span
                      className={cn(
                        'size-4 shrink-0 rounded-full border-2',
                        closeMode === 'period'
                          ? 'border-primary bg-primary shadow-[inset_0_0_0_3px] shadow-background'
                          : 'border-muted-foreground/40',
                      )}
                      aria-hidden
                    />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {t('payroll.close.modePeriodHint')}
                  </p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setCloseMode('worker')}
              className={cn(
                'rounded-xl border p-4 text-left transition',
                closeMode === 'worker'
                  ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/30'
                  : 'border-border/70 bg-muted/20 hover:border-border hover:bg-muted/40',
              )}
            >
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl',
                    closeMode === 'worker'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  <UserRound className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold tracking-tight">
                      {t('payroll.close.modeWorker')}
                    </p>
                    <span
                      className={cn(
                        'size-4 shrink-0 rounded-full border-2',
                        closeMode === 'worker'
                          ? 'border-primary bg-primary shadow-[inset_0_0_0_3px] shadow-background'
                          : 'border-muted-foreground/40',
                      )}
                      aria-hidden
                    />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {t('payroll.close.modeWorkerHint')}
                  </p>
                </div>
              </div>
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border/50 bg-muted/20 p-3 sm:p-4">
            {isWorkerMode ? (
              <div className="min-w-48 flex-1">
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  {t('payroll.close.worker')}
                </label>
                <Select value={workerId || undefined} onValueChange={setWorkerId}>
                  <SelectTrigger className="bg-background">
                    <SelectValue placeholder={t('payroll.close.workerPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {workerOptions.map((w) => (
                      <SelectItem key={w.workerId} value={w.workerId}>
                        {w.workerName}
                        {roles[w.role] ? ` · ${roles[w.role]}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="min-w-40 flex-1">
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                {t('payroll.close.from')}
              </label>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromTouched(e.target.value)}
                className="bg-background"
              />
            </div>
            <div className="min-w-40 flex-1">
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                {t('payroll.close.to')}
              </label>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToTouched(e.target.value)}
                className="bg-background"
              />
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            {t('payroll.close.leftoverHint')}
          </p>

          {(preview.data?.pendingCompletion?.orderCount ?? 0) > 0 ? (
            <div className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-950 dark:text-amber-100">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0 space-y-1">
                <p>
                  {t('payroll.close.pendingCompletion', {
                    orders: String(preview.data!.pendingCompletion!.orderCount),
                  })}
                </p>
                <p className="text-xs opacity-80">
                  {t('payroll.close.pendingCompletionDetail', {
                    workLogs: String(
                      preview.data!.pendingCompletion!.workLogCount,
                    ),
                    pickups: String(
                      preview.data!.pendingCompletion!.pickupOrderCount,
                    ),
                    deliveries: String(
                      preview.data!.pendingCompletion!.deliveryOrderCount,
                    ),
                    operators: String(
                      preview.data!.pendingCompletion!.operatorOrderCount,
                    ),
                  })}
                </p>
              </div>
            </div>
          ) : null}

          {isWorkerMode && !workerId ? (
            <p className="text-sm text-muted-foreground">
              {t('payroll.close.pickWorker')}
            </p>
          ) : preview.isLoading ? (
            <div className="flex items-center gap-3 py-8 text-sm text-muted-foreground">
              <div className="size-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
              {t('common.loading')}
            </div>
          ) : hasRows ? (
            <>
              {/* Jamlanma — yopilayotgan hisob tarkibi */}
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <FinanceSummaryCard
                    icon={Wallet}
                    label={t('payroll.summary.total')}
                    value={formatMoney(total)}
                    tone="green"
                    hint={t('payroll.summary.totalHint')}
                  />
                  <FinanceSummaryCard
                    icon={UsersRound}
                    label={t('payroll.summary.workers')}
                    value={String(preview.data?.workerCount ?? rows.length)}
                    tone="blue"
                  />
                  <FinanceSummaryCard
                    icon={Coins}
                    label={t('payroll.summary.base')}
                    value={formatMoney(baseTotal)}
                    tone="violet"
                  />
                  <FinanceSummaryCard
                    icon={TrendingUp}
                    label={t('payroll.summary.variable')}
                    value={formatMoney(varTotal)}
                    tone="teal"
                    hint={t('payroll.summary.variableHint')}
                  />
                  {bonusTotal > 0 ? (
                    <FinanceSummaryCard
                      icon={Gift}
                      label={t('payroll.summary.bonus')}
                      value={formatMoney(bonusTotal)}
                      tone="amber"
                      hint={t('payroll.summary.bonusHint')}
                    />
                  ) : null}
                  <FinanceSummaryCard
                    icon={TriangleAlert}
                    label={t('payroll.summary.penalty')}
                    value={
                      penaltyTotal > 0
                        ? `−${formatMoney(penaltyTotal)}`
                        : formatMoney(0)
                    }
                    tone="red"
                    hint={t('payroll.summary.penaltyHint')}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('payroll.summary.compositionNote')}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {t('payroll.close.detailHint')}
                  </p>
                </div>
                <div className="overflow-hidden rounded-xl border border-border/60">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>{t('payroll.table.worker')}</TableHead>
                          <TableHead>{t('payroll.table.role')}</TableHead>
                          <TableHead className="text-right">
                            {t('payroll.table.base')}
                          </TableHead>
                          <TableHead className="text-right">
                            {t('payroll.table.variable')}
                          </TableHead>
                          {bonusTotal > 0 ? (
                            <TableHead className="text-right">
                              {t('payroll.table.bonus')}
                            </TableHead>
                          ) : null}
                          <TableHead className="text-right">
                            {t('payroll.table.penalty')}
                          </TableHead>
                          <TableHead className="text-right">
                            {t('payroll.table.earned')}
                          </TableHead>
                          <TableHead className="w-10" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.map((r) => (
                          <TableRow
                            key={`${r.workerId}-${r.role}`}
                            className="group cursor-pointer"
                            onClick={() =>
                              setDetailWorker({
                                id: r.workerId,
                                name: r.workerName,
                              })
                            }
                          >
                            <TableCell className="whitespace-nowrap font-medium">
                              {r.workerName}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">
                              {roles[r.role] ?? r.role}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                              {Number(r.baseAmount) > 0
                                ? formatMoney(r.baseAmount)
                                : '—'}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                              {Number(r.variableAmount) > 0
                                ? formatMoney(r.variableAmount)
                                : '—'}
                            </TableCell>
                            {bonusTotal > 0 ? (
                              <TableCell className="whitespace-nowrap text-right tabular-nums text-emerald-600">
                                {Number(r.bonusAmount) > 0
                                  ? formatMoney(r.bonusAmount)
                                  : '—'}
                              </TableCell>
                            ) : null}
                            <TableCell className="whitespace-nowrap text-right tabular-nums text-red-600">
                              {Number(r.penaltyAmount) > 0
                                ? `−${formatMoney(r.penaltyAmount)}`
                                : '—'}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                              {formatMoney(r.earned)}
                            </TableCell>
                            <TableCell>
                              <div className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition group-hover:bg-primary/10 group-hover:text-primary">
                                <ChevronRight className="size-4" />
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>

              {zeroTotal && (
                <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/30">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <p className="text-amber-800 dark:text-amber-300">
                    {t('payroll.close.ratesNotSetTitle')}{' '}
                    <Link
                      to="/settings?tab=payroll"
                      className="font-medium underline underline-offset-2"
                    >
                      {t('payroll.close.ratesNotSetLink')}
                    </Link>{' '}
                    {t('payroll.close.ratesNotSetBody')}
                  </p>
                </div>
              )}

              {showOverlapWarn && (
                <div className="flex flex-col gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm dark:border-red-900/50 dark:bg-red-950/30 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" />
                    <div className="space-y-1 text-red-800 dark:text-red-300">
                      <p>
                        {isWorkerMode
                          ? t('payroll.close.workerOverlapWarn', {
                              from: formatDate(overlap!.periodFrom),
                              to: formatDate(overlap!.periodTo),
                              name: selectedWorkerName || '—',
                            })
                          : t('payroll.close.overlapWarn', {
                              from: formatDate(overlap!.periodFrom),
                              to: formatDate(overlap!.periodTo),
                            })}
                      </p>
                      <p className="text-xs opacity-90">
                        {isWorkerMode
                          ? t('payroll.close.workerOverlapExplain')
                          : t('payroll.close.overlapExplain')}
                      </p>
                      {!isWorkerMode && suggested ? (
                        <p className="text-xs opacity-90">
                          {t('payroll.close.suggestHint', {
                            from: formatDate(suggested.from),
                            to: formatDate(suggested.to),
                          })}
                        </p>
                      ) : null}
                      {!isWorkerMode && !suggested && nothingLeftToClose ? (
                        <p className="text-xs opacity-90">
                          {t('payroll.close.nothingLeft')}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  {!isWorkerMode && suggested ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 border-red-300 bg-white text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-transparent dark:text-red-200"
                      onClick={applySuggestedPeriod}
                    >
                      {t('payroll.close.useSuggested')}
                    </Button>
                  ) : null}
                </div>
              )}

              {isWorkerMode && overlap && hasRows ? (
                <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/30">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <p className="text-amber-800 dark:text-amber-300">
                    {t('payroll.close.workerPartialHint', {
                      from: formatDate(overlap.periodFrom),
                      to: formatDate(overlap.periodTo),
                    })}
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button asChild variant="outline">
                  <Link to="/payroll/accounts">
                    <HandCoins className="size-4" />
                    {t('nav.employeeAccounts')}
                  </Link>
                </Button>
                <Button
                  onClick={() => setFinalizeOpen(true)}
                  disabled={finalizeDisabled}
                >
                  <CheckCircle2 className="size-4" />
                  {isWorkerMode
                    ? t('payroll.close.finalizeWorker')
                    : t('payroll.close.finalize')}
                </Button>
              </div>
            </>
          ) : (
            <EmptyGuide />
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={finalizeOpen}
        onOpenChange={setFinalizeOpen}
        title={
          isWorkerMode
            ? t('payroll.close.confirmWorkerTitle')
            : t('payroll.close.confirmTitle')
        }
        description={
          isWorkerMode
            ? t('payroll.close.confirmWorkerDesc', {
                name: selectedWorkerName || '—',
                from: formatDate(fromIso),
                to: formatDate(toIso),
                total: formatMoney(total),
              })
            : t('payroll.close.confirmDesc', {
                from: formatDate(fromIso),
                to: formatDate(toIso),
                total: formatMoney(total),
                workers: String(preview.data?.workerCount ?? rows.length),
              })
        }
        confirmLabel={
          finalize.isPending
            ? t('common.actions.saving')
            : isWorkerMode
              ? t('payroll.close.finalizeWorker')
              : t('payroll.close.finalize')
        }
        confirmVariant="default"
        isLoading={finalize.isPending}
        onConfirm={() => {
          void handleFinalize();
        }}
      />

      {/* Tarix */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">
          {t('payroll.history.title')}
        </h2>

        {listRows.length > 0 ? (
          <ListToolbar
            search={historySearch}
            onSearchChange={(v) => {
              setHistorySearch(v);
              setHistoryPage(1);
            }}
            searchPlaceholder={t('payroll.history.searchPlaceholder')}
            filters={[
              {
                key: 'status',
                label: t('payroll.history.status'),
                value: historyStatus,
                options: [
                  {
                    value: 'finalized',
                    label: t('payroll.history.finalized'),
                  },
                  {
                    value: 'voided',
                    label: t('payroll.history.voided'),
                  },
                ],
                onChange: (v) => {
                  setHistoryStatus(v as 'finalized' | 'voided' | '');
                  setHistoryPage(1);
                },
              },
              {
                key: 'scope',
                label: t('payroll.history.scope'),
                value: historyScope,
                options: [
                  {
                    value: 'period',
                    label: t('payroll.history.scopePeriod'),
                  },
                  {
                    value: 'worker',
                    label: t('payroll.history.scopeWorker'),
                  },
                ],
                onChange: (v) => {
                  setHistoryScope(v as PayrollScope | '');
                  setHistoryPage(1);
                },
              },
            ]}
            onClear={resetHistoryFilters}
            showClear={historyFiltersActive}
          />
        ) : null}

        <Card>
          <CardContent className="p-0">
            {listRows.length === 0 ? (
              <p className="px-6 py-6 text-sm text-muted-foreground">
                {t('payroll.history.empty')}
              </p>
            ) : filteredHistory.length === 0 ? (
              <p className="px-6 py-6 text-sm text-muted-foreground">
                {t('common.search.noResults')}
              </p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('payroll.history.period')}</TableHead>
                        <TableHead>{t('payroll.history.scope')}</TableHead>
                        <TableHead className="text-right">
                          {t('payroll.summary.workers')}
                        </TableHead>
                        <TableHead className="text-right">
                          {t('payroll.table.earned')}
                        </TableHead>
                        <TableHead>{t('payroll.history.by')}</TableHead>
                        <TableHead>{t('payroll.history.status')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pagedHistory.map((p) => (
                        <TableRow
                          key={p.id}
                          className="cursor-pointer"
                          onClick={() => setOpenPayrollId(p.id)}
                        >
                          <TableCell className="whitespace-nowrap font-medium">
                            {formatDate(p.periodFrom)} —{' '}
                            {formatDate(p.periodTo)}
                          </TableCell>
                          <TableCell>
                            {payrollScope(p) === 'worker' ? (
                              <span className="inline-flex max-w-48 flex-col gap-0.5">
                                <span className="w-fit rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 dark:bg-sky-950/40 dark:text-sky-300">
                                  {t('payroll.history.scopeWorker')}
                                </span>
                                <span className="truncate text-xs text-muted-foreground">
                                  {(p.workerNames ?? []).join(', ') || '—'}
                                </span>
                              </span>
                            ) : (
                              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                                {t('payroll.history.scopePeriod')}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {p.workerCount}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {formatMoney(p.totalAmount)}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {p.createdByName ?? '—'}
                          </TableCell>
                          <TableCell>
                            {p.status === 'voided' ? (
                              <span className="rounded-full bg-red-100 px-2 py-1 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
                                {t('payroll.history.voided')}
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                {t('payroll.history.finalized')}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="border-t border-border/60 px-4 py-3">
                  <Pagination
                    meta={historyMeta}
                    onPageChange={setHistoryPage}
                    onLimitChange={(limit) => {
                      setHistoryLimit(limit);
                      setHistoryPage(1);
                    }}
                  />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {openPayrollId && (
        <PayrollDetailDialog
          id={openPayrollId}
          onClose={() => setOpenPayrollId(null)}
        />
      )}

      {detailWorker ? (
        <WorkerPayBreakdownDialog
          open
          onOpenChange={(o) => !o && setDetailWorker(null)}
          workerId={detailWorker.id}
          workerName={detailWorker.name}
          fromIso={fromIso}
          toIso={toIso}
          includePaid={false}
        />
      ) : null}
    </div>
  );
}

function PayrollDetailDialog({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { roles } = useLabels();
  const { data, isLoading } = usePayroll(id);
  const isAdmin = useAuthStore((s) => s.user?.role === 'company_admin');
  const companyName = useAuthStore((s) => s.user?.companyName) ?? '—';
  const voidPayroll = useVoidPayroll();
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [detailWorker, setDetailWorker] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const handleVoid = async () => {
    await voidPayroll.mutateAsync({ id, reason: voidReason.trim() });
    setVoidOpen(false);
    setVoidReason('');
    onClose();
  };

  const buildPrintInput = () => {
    if (!data) return null;
    return {
      companyName,
      periodLabel: `${formatDate(data.periodFrom)} — ${formatDate(data.periodTo)}`,
      closedBy: data.createdByName,
      totalAmount: data.totalAmount,
      entries: data.entries.map((e) => ({
        workerName: e.workerName,
        roleLabel: roles[e.role] ?? e.role,
        baseAmount: e.baseAmount,
        variableAmount: e.variableAmount,
        earnedAmount: e.earnedAmount,
        workCount: e.workCount,
      })),
      labels: {
        registerTitle: t('payroll.payslip.registerTitle'),
        payslipTitle: t('payroll.payslip.payslipTitle'),
        company: t('payroll.payslip.company'),
        period: t('payroll.payslip.period'),
        closedBy: t('payroll.payslip.closedBy'),
        worker: t('payroll.table.worker'),
        role: t('payroll.table.role'),
        base: t('payroll.table.base'),
        variable: t('payroll.table.variable'),
        earned: t('payroll.table.earned'),
        total: t('payroll.close.total'),
        signature: t('payroll.payslip.signature'),
        date: t('payroll.payslip.date'),
        pageOf: (n: number, total: number) =>
          t('payroll.payslip.pageOf', { n, total }),
      },
    };
  };

  const handlePrintRegister = () => {
    const input = buildPrintInput();
    if (!input) return;
    if (!printPayrollRegister(input)) {
      appToast.error(translate('toast.payroll.printBlocked'));
    }
  };

  const handlePrintPayslips = () => {
    const input = buildPrintInput();
    if (!input) return;
    if (!printPayrollPayslips(input)) {
      appToast.error(translate('toast.payroll.printBlocked'));
    }
  };

  const periodTitle = data
    ? `${formatDate(data.periodFrom)} — ${formatDate(data.periodTo)}`
    : t('payroll.history.title');

  const periodDesc = data
    ? [
        (data.scope ?? 'period') === 'worker'
          ? t('payroll.history.scopeWorker')
          : t('payroll.history.scopePeriod'),
        data.createdByName,
        `${data.entries.length} ${t('payroll.summary.workers').toLowerCase()}`,
        data.status === 'voided' ? t('payroll.history.voided') : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  return (
    <>
      <Dialog
        open
        onOpenChange={(o) => {
          // Ichki modal ochiq bo‘lsa tashqi yopilmasin
          if (!o && !detailWorker && !voidOpen) onClose();
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{periodTitle}</DialogTitle>
            {periodDesc ? (
              <DialogDescription>{periodDesc}</DialogDescription>
            ) : null}
          </DialogHeader>

          <DialogBody>
            {isLoading || !data ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t('common.loading')}
              </p>
            ) : (
              <div className="space-y-1">
                {data.status === 'voided' ? (
                  <div className="mb-3 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
                    <p className="font-medium">{t('payroll.void.banner')}</p>
                    <p className="mt-0.5 text-red-700/80 dark:text-red-300/80">
                      {t('payroll.void.reason', {
                        reason:
                          data.voidReason ?? t('payroll.void.reasonMissing'),
                      })}
                      {data.voidedByName ? ` · ${data.voidedByName}` : ''}
                    </p>
                  </div>
                ) : null}

                <div className="flex items-start gap-3 py-2.5">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <Wallet className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm text-muted-foreground">
                        {t('payroll.close.total')}
                      </p>
                      <p className="shrink-0 text-sm font-semibold tabular-nums">
                        {formatMoney(data.totalAmount)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-border/50">
                  {data.entries.map((e) => {
                    const parts: string[] = [];
                    if (Number(e.baseAmount) > 0) {
                      parts.push(
                        `${t('payroll.table.base')} ${formatMoney(e.baseAmount)}`,
                      );
                    }
                    if (Number(e.variableAmount) > 0) {
                      parts.push(
                        `${t('payroll.table.variable')} ${formatMoney(e.variableAmount)}`,
                      );
                    }
                    if (Number(e.bonusAmount) > 0) {
                      parts.push(
                        `${t('payroll.table.bonus')} ${formatMoney(e.bonusAmount)}`,
                      );
                    }
                    if (Number(e.penaltyAmount) > 0) {
                      parts.push(
                        `${t('payroll.table.penalty')} −${formatMoney(e.penaltyAmount)}`,
                      );
                    }

                    return (
                      <button
                        key={`${e.workerId}-${e.role}`}
                        type="button"
                        className="-mx-1 flex w-[calc(100%+0.5rem)] items-start gap-3 rounded-lg px-1 py-2.5 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
                        onClick={() =>
                          setDetailWorker({
                            id: e.workerId,
                            name: e.workerName,
                          })
                        }
                      >
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400">
                          <UsersRound className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium leading-snug">
                                {e.workerName}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                                {roles[e.role] ?? e.role}
                                {parts.length > 0
                                  ? ` · ${parts.join(' · ')}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1 pt-0.5">
                              <span className="text-sm tabular-nums">
                                {formatMoney(e.earnedAmount)}
                              </span>
                              <ChevronRight className="size-3.5 text-muted-foreground/60" />
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </DialogBody>

          {data && data.status === 'finalized' ? (
            <DialogFooter className="gap-2 sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePrintRegister}
                >
                  <Printer className="size-3.5" />
                  {t('payroll.payslip.printRegister')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePrintPayslips}
                >
                  <FileText className="size-3.5" />
                  {t('payroll.payslip.printPayslips')}
                </Button>
              </div>
              {isAdmin ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setVoidReason('');
                    setVoidOpen(true);
                  }}
                >
                  <RotateCcw className="size-3.5" />
                  {t('payroll.void.action')}
                </Button>
              ) : null}
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={voidOpen}
        onOpenChange={(o) => {
          setVoidOpen(o);
          if (!o) setVoidReason('');
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('payroll.void.title')}</DialogTitle>
            <DialogDescription>{t('payroll.void.body')}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Input
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder={t('payroll.void.reasonPlaceholder')}
              autoFocus
            />
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={voidPayroll.isPending}
              onClick={() => setVoidOpen(false)}
            >
              {t('common.actions.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                voidPayroll.isPending || voidReason.trim().length < 3
              }
              onClick={() => void handleVoid()}
            >
              <RotateCcw className="size-4" />
              {voidPayroll.isPending
                ? t('payroll.void.pending')
                : t('payroll.void.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {detailWorker && data ? (
        <WorkerPayBreakdownDialog
          open
          onOpenChange={(o) => !o && setDetailWorker(null)}
          workerId={detailWorker.id}
          workerName={detailWorker.name}
          fromIso={`${String(data.periodFrom).slice(0, 10)}T00:00:00`}
          toIso={`${String(data.periodTo).slice(0, 10)}T23:59:59`}
          includePaid
        />
      ) : null}
    </>
  );
}

function EmptyGuide() {
  const { t } = useTranslation();
  return (
    <div className="rounded-lg bg-muted/30 px-6 py-10 text-center">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Wallet className="size-6" />
      </div>
      <p className="text-base font-semibold">{t('payroll.empty.title')}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        {t('payroll.empty.hint')}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <Button asChild variant="outline">
          <Link to="/users">
            <Users className="size-4" />
            {t('payroll.empty.setSalaries')}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/settings?tab=payroll">
            <Coins className="size-4" />
            {t('payroll.empty.setRates')}
          </Link>
        </Button>
      </div>
    </div>
  );
}
