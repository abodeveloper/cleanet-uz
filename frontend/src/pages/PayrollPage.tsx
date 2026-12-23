import { joinLabels } from '@/modules/text/join-text';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  Printer,
  FileText,
  HandCoins,
  ChevronRight,
  History,
  SearchX,
  Hourglass,
  CalendarDays,
  Hammer,
  ReceiptText,
} from 'lucide-react';
import {
  ListCard,
  PageHeader,
  EmptyState,
  ListToolbar,
  InfoCallout, LoadingState } from '@/components/common';
import { Pagination } from '@/modules/pagination/components/Pagination';
import { DEFAULT_PAGE_SIZE } from '@/api/types';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Button } from '@/components/ui/button';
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
  useEmployeeAccounts,
  formatDayKeyRange,
  periodColumns,
  type PayrollScope,
} from '@/modules/payroll';
import { dictFor } from '@/i18n';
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
import { addDaysIso, payrollScope, todayIso } from '@/modules/payroll/open-period';

export function PayrollPage() {
  const { t } = useTranslation();
  // Davr chegarasi HAR DOIM aniq sana bilan («Ertaga» emas): varaqa chop
  // etiladi va imzolanadi, nisbiy nom ertasiga ma'nosiz bo'lib qolardi.
  const { formatDateAbsolute } = useFormatDate();
  const [openPayrollId, setOpenPayrollId] = useState<string | null>(null);
  const list = usePayrollList();

  const [historySearch, setHistorySearch] = useState('');
  const debouncedHistorySearch = useDebouncedValue(historySearch, 250);
  // Odatiy — faqat amaldagi varaqalar. Bekor qilingan eski hujjatlar
  // (bekor qilish endi yo'q) arxivni ifloslantirmasin — filtr bilan ko'rinadi.
  const [historyStatus, setHistoryStatus] = useState<'finalized' | 'voided' | ''>(
    'finalized',
  );
  const [historyScope, setHistoryScope] = useState<PayrollScope | ''>('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLimit, setHistoryLimit] = useState(DEFAULT_PAGE_SIZE);

  const listRows = useMemo(() => list.data ?? [], [list.data]);
  // «Turi» va «Holat» faqat ESKI hujjatlarda farq qiladi: qo'lda yakka
  // yopish va varaqani bekor qilish olib tashlangan, tizim doim butun
  // korxona davrini muhrlaydi. Har qatorda bir xil «Davr · Yopilgan» hech
  // narsa aytmay chalg'itardi — ustun va filtrlar faqat eski yozuv bo'lsa.
  const hasLegacy = useMemo(
    () =>
      listRows.some(
        (p) => payrollScope(p) === 'worker' || p.status === 'voided',
      ),
    [listRows],
  );

  const filteredHistory = useMemo(() => {
    const q = debouncedHistorySearch.trim().toLowerCase();
    return listRows.filter((p) => {
      if (historyStatus && p.status !== historyStatus) return false;
      if (historyScope && payrollScope(p) !== historyScope) return false;
      if (!q) return true;
      const names = (p.workerNames ?? []).join(' ').toLowerCase();
      const from = String(p.periodFrom).slice(0, 10);
      const to = String(p.periodTo).slice(0, 10);
      return (
        names.includes(q) ||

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
    !!historySearch.trim() || historyStatus !== 'finalized' || !!historyScope;

  const resetHistoryFilters = () => {
    setHistorySearch('');
    setHistoryStatus('finalized');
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
    <div className="space-y-4">
      <PageHeader
        title={t('payroll.title')}
        description={t('payroll.description')}
        icon={ReceiptText}
        primary={{ label: t('nav.employeeAccounts'), shortLabel: t('payroll.accountsShort'), icon: HandCoins, to: '/payroll/accounts', outline: true }}
      />

      <InfoCallout title={t('payroll.sealing.autoTitle')}>
        {t('payroll.sealing.autoBody')}
      </InfoCallout>

      <CurrentPeriodCard />

      <div className="space-y-3">
      {/* Tarix */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">
          {t('payroll.history.title')}
        </h2>

        {listRows.length === 0 ? (
          <EmptyState
            icon={History}
            title={t('payroll.history.empty')}
            description={t('payroll.history.emptyHint')}
          />
        ) : (
          <ListCard
            total={filteredHistory.length}
            padded={filteredHistory.length === 0}
            toolbar={
              <ListToolbar
            total={filteredHistory.length}
            search={historySearch}
            onSearchChange={(v) => {
              setHistorySearch(v);
              setHistoryPage(1);
            }}
            searchPlaceholder={t('payroll.history.searchPlaceholder')}
            filters={!hasLegacy ? [] : [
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
            }
            footer={filteredHistory.length === 0 ? undefined : (
                <Pagination
                  meta={historyMeta}
                  onPageChange={setHistoryPage}
                  onLimitChange={(limit) => {
                    setHistoryLimit(limit);
                    setHistoryPage(1);
                  }}
                />
            )}
          >
            {filteredHistory.length === 0 ? (
              <EmptyState
                bare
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
                <Table phone="cards" phoneHideEmpty>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('payroll.history.period')}</TableHead>
                      {hasLegacy ? (
                        <TableHead>{t('payroll.history.scope')}</TableHead>
                      ) : null}
                      <TableHead className="text-right">
                        {t('payroll.summary.workers')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('payroll.table.earned')}
                      </TableHead>
                      {hasLegacy ? (
                        <TableHead>{t('payroll.history.status')}</TableHead>
                      ) : null}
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
                        {hasLegacy ? (
                        <TableCell>
                          {payrollScope(p) === 'worker' ? (
                            <span className="inline-flex max-w-48 flex-col gap-0.5">
                              <span className="w-fit rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 dark:bg-sky-400/12 dark:text-sky-300">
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
                        ) : null}
                        <TableCell className="text-right">
                          {p.workerCount}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatMoney(p.totalAmount)}
                        </TableCell>
                        {hasLegacy ? (
                        <TableCell>
                          {p.status === 'voided' ? (
                            <span className="rounded-full bg-red-100 px-2 py-1 text-xs font-medium text-red-700 dark:bg-red-400/12 dark:text-red-300">
                              {t('payroll.history.voided')}
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-400/12 dark:text-emerald-300">
                              {t('payroll.history.finalized')}
                            </span>
                          )}
                        </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
            )}
          </ListCard>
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

/**
 * Hali MUHRLANMAGAN joriy davr. Varaqa davr tugagach tushadi, shu paytgacha
 * sahifada «hozirgi hafta qayerda?» degan savolga javob yo'q edi. Bu —
 * varaqa EMAS (raqam har kuni o'sadi), shuning uchun jadvaldan tashqarida,
 * alohida karta; bosilsa jonli hisob — «Xodim hisoblari».
 * Summa varaqa bilan bir qoida: asosiy maosh + ish haqi (`periodColumns`).
 */
function CurrentPeriodCard() {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const today = todayIso();
  const { data } = useEmployeeAccounts(today);
  const view = data?.period?.view;
  if (!data || !view?.from || view.kind === 'all') return null;
  const months = dictFor(locale).date.months;
  const monthFirst = locale === 'en';
  const total = data.rows.reduce(
    (sum, r) => sum + (r.period ? periodColumns(r.period).earned : 0),
    0,
  );
  const sealDay = view.payday ?? addDaysIso(view.to, 1);
  return (
    <Link
      to={`/payroll/accounts?month=${view.key}`}
      className="group flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-amber-300/80 bg-card px-4 py-3 transition-colors hover:bg-muted/40 dark:border-amber-500/40 sm:flex-nowrap"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
        <Hourglass className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          {t('payroll.history.current.title')}:{' '}
          {formatDayKeyRange(view.from, view.to, months, monthFirst)}
        </span>
        <span className="block text-xs text-muted-foreground">
          {t('payroll.history.current.running')},{' '}
          {t('payroll.history.current.sealsOn', {
            date: formatDayKeyRange(sealDay, sealDay, months, monthFirst),
          })}
        </span>
      </span>
      {/* Telefonda summa pastki qatorda: yonida davr sanasi ikkiga bo'linardi. */}
      <span className="text-right max-sm:order-last max-sm:flex max-sm:w-full max-sm:items-baseline max-sm:justify-between max-sm:border-t max-sm:border-border/60 max-sm:pt-2 sm:ml-auto">
        <span className="block text-xs text-muted-foreground">
          {t('payroll.history.current.soFar')}
        </span>
        <span className="block text-sm font-semibold tabular-nums">
          {formatMoney(total)}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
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
  const { formatDateAbsolute, locale } = useFormatDate();
  // Lavozim nomi: yuvuvchi/qadoqlovchi — «Tsex xodimi».
  const { positions: roles } = useLabels();
  const { data, isLoading } = usePayroll(id);
  const companyName = useAuthStore((s) => s.user?.companyName) ?? '—';
  const [detailWorker, setDetailWorker] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const buildPrintInput = () => {
    if (!data) return null;
    return {
      companyName,
      // Chop etilgan qog'oz IMZOLANADI va saqlanadi, ya'ni matn o'qilgan
      // kunga bog'liq bo'lmasligi kerak: «Davr: 1 sentabr — Ertaga» ertasiga
      // qaysi kun haqida ekanini aytmay qo'yadi.
      periodLabel: `${formatDateAbsolute(data.periodFrom)} — ${formatDateAbsolute(data.periodTo)}`,
      // Varaqani tizim muhrlaydi (qo'lda yopish yo'q).
      closedBy: t('payroll.history.autoSealed'),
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

  // Sarlavha ANIQ sana bilan (chop etilgan qog'oz bilan bir xil) — lekin
  // ixcham: «20–26 sentabr 2026», ikki marta takrorlangan oy/yil emas.
  const months = dictFor(locale).date.months;
  const fromKey = data ? toDateLocalValue(data.periodFrom) : '';
  const toKey = data ? toDateLocalValue(data.periodTo) : '';
  const periodTitle = data
    ? `${formatDayKeyRange(fromKey, toKey, months, locale === 'en')}${
        fromKey.slice(0, 4) === toKey.slice(0, 4) ? ` ${toKey.slice(0, 4)}` : ''
      }`
    : t('payroll.history.title');

  // «Davr» yozilmaydi — yangi varaqa doim davr (turi faqat eski yakka
  // hujjatda aytiladi).
  const periodDesc = data
    ? joinLabels([
        (data.scope ?? 'period') === 'worker'
          ? t('payroll.history.scopeWorker')
          : null,
        t('payroll.history.sheet.workersCount', { count: data.entries.length }),
        data.status === 'voided' ? t('payroll.history.voided') : null,
      ])
    : undefined;

  const sums = data
    ? data.entries.reduce(
        (acc, e) => ({
          base: acc.base + Number(e.baseAmount || 0),
          work: acc.work + Number(e.variableAmount || 0),
        }),
        { base: 0, work: 0 },
      )
    : { base: 0, work: 0 };

  return (
    <>
      <Dialog
        open
        onOpenChange={(o) => {
          // Ichki modal ochiq bo‘lsa tashqi yopilmasin
          if (!o && !detailWorker) onClose();
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{periodTitle}</DialogTitle>
            {periodDesc ? (
              <DialogDescription>{periodDesc}</DialogDescription>
            ) : null}
          </DialogHeader>

          <DialogBody>
            {isLoading || !data ? (
              <LoadingState bare />
            ) : (
              <div className="space-y-4">
                {data.status === 'voided' ? (
                  <InfoCallout tone="warning" title={t('payroll.void.banner')}>
                    {t('payroll.void.reason', {
                      reason: data.voidReason ?? t('payroll.void.reasonMissing'),
                    })}
                    {data.voidedByName ? ` (${data.voidedByName})` : ''}
                  </InfoCallout>
                ) : null}

                {/* Jami — tenglama bo'lib: asosiy + ish haqi = jami. */}
                <div className="grid gap-2 sm:grid-cols-3">
                  <SheetTotal
                    icon={CalendarDays}
                    label={t('payroll.table.base')}
                    value={sums.base}
                  />
                  <SheetTotal
                    icon={Hammer}
                    label={t('payroll.history.sheet.work')}
                    value={sums.work}
                  />
                  <SheetTotal
                    icon={Wallet}
                    label={t('payroll.close.total')}
                    value={Number(data.totalAmount)}
                    strong
                  />
                </div>

                {/* Ro'yxat — har summa O'Z ustunida. Ilgari rol, asosiy maosh
                    va ish haqi bitta kulrang qatorga «·» bilan tizilib,
                    qaysi raqam nima ekani o'qilmasdi. */}
                <div className="overflow-hidden rounded-xl border border-border/70">
                  <div className="hidden grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_8rem_1rem] gap-3 border-b border-border/70 bg-muted/40 px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:grid">
                    <span>{t('payroll.table.worker')}</span>
                    <span className="text-right">{t('payroll.table.base')}</span>
                    <span className="text-right">{t('payroll.history.sheet.work')}</span>
                    <span className="text-right">{t('payroll.close.total')}</span>
                    <span />
                  </div>
                  <ul className="divide-y divide-border/60">
                    {data.entries.map((e) => {
                      const extras: string[] = [];
                      if (Number(e.bonusAmount) > 0) {
                        extras.push(
                          `${t('payroll.table.bonus')} +${formatMoney(e.bonusAmount)}`,
                        );
                      }
                      if (Number(e.penaltyAmount) > 0) {
                        extras.push(
                          `${t('payroll.table.penalty')} −${formatMoney(e.penaltyAmount)}`,
                        );
                      }
                      return (
                        <li key={`${e.workerId}-${e.role}`}>
                          <button
                            type="button"
                            className="grid w-full grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none sm:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_8rem_1rem]"
                            onClick={() =>
                              setDetailWorker({ id: e.workerId, name: e.workerName })
                            }
                          >
                            <span className="flex min-w-0 items-center gap-3">
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                                {initialsOf(e.workerName)}
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium">
                                  {e.workerName}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {roles[e.role] ?? e.role}
                                  {extras.length ? `: ${joinLabels(extras)}` : ''}
                                </span>
                              </span>
                            </span>
                            <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">
                              {moneyOrDash(e.baseAmount)}
                            </span>
                            <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">
                              {moneyOrDash(e.variableAmount)}
                            </span>
                            <span className="text-right text-sm font-semibold tabular-nums">
                              {formatMoney(e.earnedAmount)}
                            </span>
                            <ChevronRight className="size-4 text-muted-foreground/60" />
                            {/* Telefonda ustun yo'q — qismlar to'liq kenglikda,
                                faqat noldan farqlisi. */}
                            <span className="col-span-3 -mt-1.5 flex flex-wrap gap-x-3 pl-12 text-xs tabular-nums text-muted-foreground sm:hidden">
                              {Number(e.baseAmount) > 0 ? (
                                <span>
                                  {t('payroll.table.base')}: {formatMoney(e.baseAmount)}
                                </span>
                              ) : null}
                              {Number(e.variableAmount) > 0 ? (
                                <span>
                                  {t('payroll.history.sheet.work')}: {formatMoney(e.variableAmount)}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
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
                  onClick={handlePrintRegister}
                >
                  <Printer className="size-4" />
                  {t('payroll.payslip.printRegister')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePrintPayslips}
                >
                  <FileText className="size-4" />
                  {t('payroll.payslip.printPayslips')}
                </Button>
              </div>
            </DialogFooter>
          ) : null}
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

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '—';
}

function moneyOrDash(v: string | number | null | undefined): string {
  return Number(v) > 0 ? formatMoney(v as string) : '—';
}

function SheetTotal({
  icon: Icon,
  label,
  value,
  strong,
}: {
  icon: typeof Wallet;
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div
      className={
        strong
          ? 'flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5 sm:block'
          : 'flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 px-3 py-2.5 sm:block'
      }
    >
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" />
        <span className="truncate">{label}</span>
      </p>
      <p
        className={
          strong
            ? 'text-base font-semibold tabular-nums text-primary sm:mt-1 sm:text-lg'
            : 'text-base font-semibold tabular-nums sm:mt-1 sm:text-lg'
        }
      >
        {formatMoney(value)}
      </p>
    </div>
  );
}
