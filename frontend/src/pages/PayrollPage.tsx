import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  UsersRound,
  RotateCcw,
  Printer,
  FileText,
  HandCoins,
  ChevronRight,
  Info,
  History,
  SearchX,
} from 'lucide-react';
import {
  PageHeader,
  EmptyState,
  ListToolbar,
} from '@/components/common';
import { Pagination } from '@/modules/pagination/components/Pagination';
import { DEFAULT_PAGE_SIZE } from '@/api/types';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  usePayrollList,
  usePayroll,
  useVoidPayroll,
  type PayrollScope,
} from '@/modules/payroll';
import { formatMoney } from '@/lib/utils';
import {
  printPayrollPayslips,
  printPayrollRegister,
} from '@/lib/payroll-payslip-print';
import { appToast } from '@/lib/app-toast';
import { useTranslation, useFormatDate } from '@/i18n';
import { toDateLocalValue } from '@/lib/format-date';
import { translate } from '@/i18n/translate';
import { useLabels } from '@/i18n/useLabels';
import { useAuthStore } from '@/stores/auth-store';
import { WorkerPayBreakdownDialog } from '@/components/payroll/WorkerPayBreakdownDialog';
import { payrollScope } from '@/modules/payroll/open-period';

export function PayrollPage() {
  const { t } = useTranslation();
  // Davr chegarasi HAR DOIM aniq sana bilan («Ertaga» emas): varaqa chop
  // etiladi va imzolanadi, nisbiy nom ertasiga ma'nosiz bo'lib qolardi.
  const { formatDateAbsolute } = useFormatDate();
  const [openPayrollId, setOpenPayrollId] = useState<string | null>(null);
  const list = usePayrollList();

  const [historySearch, setHistorySearch] = useState('');
  const debouncedHistorySearch = useDebouncedValue(historySearch, 250);
  const [historyStatus, setHistoryStatus] = useState<'finalized' | 'voided' | ''>(
    '',
  );
  const [historyScope, setHistoryScope] = useState<PayrollScope | ''>('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLimit, setHistoryLimit] = useState(DEFAULT_PAGE_SIZE);

  const listRows = useMemo(() => list.data ?? [], [list.data]);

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

  // «Oylik varaqalar» — faqat ARXIV. Qo'lda yopish YO'Q: oylar tizim
  // tomonidan har oyning 1-kuni muhrlanadi (`PayrollCloseScheduler`).
  // Yopish pulni harakatlantirmaydi — qoldiq jonli, pul «Bugun
  // to'lanadi» va «Xodim hisoblari» da «Berdim» bilan beriladi. Ilgari bu
  // yerda yopish ekrani «To'planmoqda» raqamini ikkinchi marta ko'rsatib
  // turardi va foydalanuvchi uni haqli ravishda «ortiqcha» deb ko'rsatgan.
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('payroll.title')}
        description={t('payroll.description')}
        icon={Wallet}
        action={
          <Button asChild variant="outline">
            <Link to="/payroll/accounts">
              <HandCoins className="size-4" />
              {t('nav.employeeAccounts')}
            </Link>
          </Button>
        }
      />

      <div className="flex gap-3 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-3 text-sm text-sky-950 dark:text-sky-100">
        <Info className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium leading-snug">
            {t('payroll.sealing.autoTitle')}
          </p>
          <p className="text-xs leading-relaxed opacity-90">
            {t('payroll.sealing.autoBody')}
          </p>
        </div>
      </div>

      <div className="space-y-3">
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

        {listRows.length === 0 ? (
          <EmptyState
            icon={History}
            title={t('payroll.history.empty')}
            description={t('payroll.history.emptyHint')}
          />
        ) : filteredHistory.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={t('common.emptyFiltered.title')}
            description={t('common.emptyFiltered.description')}
            action={
              <Button variant="outline" onClick={resetHistoryFilters}>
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
                          {formatDateAbsolute(p.periodFrom)} —{' '}
                          {formatDateAbsolute(p.periodTo)}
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
            </CardContent>
          </Card>
        )}
      </div>
      </div>

      {openPayrollId && (
        <PayrollDetailDialog
          id={openPayrollId}
          onClose={() => setOpenPayrollId(null)}
        />
      )}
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
  const { formatDateAbsolute } = useFormatDate();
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
      // Chop etilgan qog'oz IMZOLANADI va saqlanadi, ya'ni matn o'qilgan
      // kunga bog'liq bo'lmasligi kerak: «Davr: 1 sentabr — Ertaga» ertasiga
      // qaysi kun haqida ekanini aytmay qo'yadi.
      periodLabel: `${formatDateAbsolute(data.periodFrom)} — ${formatDateAbsolute(data.periodTo)}`,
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

  // Ekrandagi sarlavha ham aniq sana bilan: yopilgan davr — hisob-kitob
  // CHEGARASI, «yaqin orada» degan hodisa emas. Chop etilgan qog'oz bilan
  // bir xil matn turishi ham kerak.
  const periodTitle = data
    ? `${formatDateAbsolute(data.periodFrom)} — ${formatDateAbsolute(data.periodTo)}`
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
          // `slice(0, 10)` XOM UTC sanasini olardi. Chegara endi Toshkent
          // yarim tunida, ya'ni davr boshi UTC da OLDINGI kun bo'lib turadi
          // (31-avgust 19:00Z = 1-sentabr 00:00 Toshkent) — xom kesish bir
          // kun orqaga surib yuborardi.
          fromIso={toDateLocalValue(data.periodFrom)}
          toIso={toDateLocalValue(data.periodTo)}
          includePaid
        />
      ) : null}
    </>
  );
}
