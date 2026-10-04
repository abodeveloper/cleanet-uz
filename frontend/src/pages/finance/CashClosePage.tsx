import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  CalendarCheck,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Lock,
  Unlock,
  Send,
  ArrowRight,
} from "lucide-react";
import {
  PageHeader,
  LoadingState,
  ConfirmDialog,
  InfoCallout,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  segmentTabsCountBadge,
} from "@/components/common";
import { CsvExportButton } from "@/components/common/CsvExportButton";
import { MoneyTransferDialog } from "@/components/finance/MoneyTransferDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { moneyPlaceLabel, sortMoneyPlaces, useMoneyPlaces, type MoneyPlaceKind } from "@/modules/money";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCashClose,
  useSaveCashClose,
  useReopenCashClose,
} from "@/modules/reports";
import { cn, formatMoney } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { useAuthStore } from "@/stores/auth-store";

/** Telefonda tab o'z kengligida turadi (ro'yxat yonga siljiydi). */
const tabTrigger = cn(segmentTabsTrigger, "w-auto flex-none sm:flex-1");

type DetailTab = "payments" | "expenses" | "salary" | "transfers" | "pending";

function toIsoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shiftIso(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
}

export function CashClosePage() {
  const { t } = useTranslation();
  const { formatDateTime, formatDate } = useFormatDate();
  const { paymentMethods, expenseCategories } = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === "company_admin";

  const [date, setDate] = useState(() => toIsoDate(new Date()));
  const [tab, setTab] = useState<DetailTab>("payments");
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [reopenConfirmOpen, setReopenConfirmOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  /**
   * Qaysi kassa. Bo'sh — o'z kassasi (server tanlaydi). Har kassa o'z
   * kunini yopadi: ikki kassirning puli bitta sanoqqa aralashmasin.
   */
  const [placeId, setPlaceId] = useState<string | undefined>(undefined);
  /** Faqat foydalanuvchi tahrirlaganda — server qiymatini yashirmaslik uchun. */
  const [draft, setDraft] = useState<{
    key: string;
    counted: string;
    note: string;
  } | null>(null);

  const { data, isLoading, isFetching } = useCashClose(date, placeId);
  const { data: moneyPlaces } = useMoneyPlaces(sendOpen);
  const placeName = (p: { kind: MoneyPlaceKind; userName: string | null; name?: string | null }) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
  const draftKey = `${date}|${data?.place.id ?? ""}`;
  const canClose = !!data?.canClose;
  const saveMutation = useSaveCashClose();
  const reopenMutation = useReopenCashClose();

  const isClosed = !!data?.record?.isClosed;

  const countedInput =
    draft?.key === draftKey
      ? draft.counted
      : data?.record
        ? String(Number(data.record.countedCash))
        : "";
  const noteInput =
    draft?.key === draftKey ? draft.note : (data?.record?.note ?? "");

  const setCountedInput = (value: string) =>
    setDraft({ key: draftKey, counted: value, note: noteInput });
  const setNoteInput = (value: string) =>
    setDraft({ key: draftKey, counted: countedInput, note: value });

  const methodLabel = (m: string) =>
    paymentMethods.find((x) => x.value === m)?.label ?? m;
  const catLabel = (c: string) =>
    expenseCategories.find((x) => x.value === c)?.label ?? c;

  const typeLabel = (type: string) => {
    if (type === "order") return t("finance.cashClose.type.order");
    if (type === "advance") return t("finance.cashClose.type.advance");
    if (type === "debt_repayment") return t("finance.cashClose.type.debt");
    return type;
  };

  const expected = Number(data?.netCashExpected ?? 0);
  const counted = Number(
    String(countedInput).replace(/\s/g, "").replace(",", "."),
  );
  const hasCounted = countedInput.trim() !== "" && Number.isFinite(counted);
  const liveDiff = hasCounted ? counted - expected : null;
  const displayDiff =
    isClosed && data?.record?.difference != null
      ? Number(data.record.difference)
      : liveDiff;

  const exportRows = useMemo(() => {
    if (!data) return [];
    const rows = [
      { Qadam: "Kassa", Summa: placeName(data.place) },
      { Qadam: "Kun boshidagi pul", Summa: data.openingBalance },
      { Qadam: "Naqd kirim (+)", Summa: data.cashIn },
      { Qadam: "Kelgan o‘tkazma (+)", Summa: data.transfersIn },
      { Qadam: "Chiqimlar (−)", Summa: data.expensesTotal },
      { Qadam: "Xodimlarga berilgan (−)", Summa: data.salaryPaid },
      { Qadam: "Topshirilgan o‘tkazma (−)", Summa: data.transfersOut },
      { Qadam: "Qaytarilgan to‘lov (−)", Summa: data.refunds },
      { Qadam: "Kassada bo‘lishi kerak", Summa: data.netCashExpected },
      { Qadam: "Click kirim", Summa: data.incomeByMethod.click },
      { Qadam: "Jami kirim (barcha usullar)", Summa: data.totalIncome },
    ];
    if (hasCounted && displayDiff != null) {
      rows.push(
        { Qadam: "Kassada sanab topilgan", Summa: counted.toFixed(2) },
        { Qadam: "Farq (sanagan − kerak)", Summa: displayDiff.toFixed(2) },
      );
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, hasCounted, counted, displayDiff]);

  const submit = (close: boolean) => {
    if (!hasCounted) return;
    saveMutation.mutate(
      {
        date,
        placeId: data?.place.id,
        countedCash: counted,
        note: noteInput.trim() || undefined,
        close,
      },
      {
        onSuccess: () => {
          setDraft(null);
          if (close) setCloseConfirmOpen(false);
        },
      },
    );
  };

  const handleReopen = () => {
    reopenMutation.mutate({ date, placeId: data?.place.id }, {
      onSuccess: () => {
        setDraft(null);
        setReopenConfirmOpen(false);
      },
    });
  };

  const today = toIsoDate(new Date());
  const yesterday = shiftIso(today, -1);
  const busy = saveMutation.isPending || reopenMutation.isPending;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("finance.cashClose.title")}
        description={t("finance.cashClose.description")}
        icon={CalendarCheck}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-xl bg-card p-1 shadow-[var(--shadow-card)]">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => setDate((d) => shiftIso(d, -1))}
                aria-label="Oldingi kun"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-8 w-[124px] border-0 sm:w-[140px] bg-transparent shadow-none focus-visible:ring-0"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => setDate((d) => shiftIso(d, 1))}
                disabled={date >= today}
                aria-label="Keyingi kun"
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
            <Button
              type="button"
              variant={date === today ? "default" : "outline"}
              onClick={() => setDate(today)}
            >
              {t("finance.cashClose.today")}
            </Button>
            <Button
              type="button"
              variant={date === yesterday ? "default" : "outline"}
              onClick={() => setDate(yesterday)}
            >
              {t("finance.cashClose.yesterday")}
            </Button>
            <CsvExportButton
              filename={`kassa-yopish-${date}`}
              title={t("finance.cashClose.title")}
              from={date}
              to={date}
              headers={["Qadam", "Summa"]}
              rows={exportRows}
            />
          </div>
        }
      />

      {isLoading || !data ? (
        <LoadingState />
      ) : (
        <div className={cn("space-y-5", isFetching && "opacity-80")}>
          {/* Asosiy hisob: chapda kun hisobi, o'ngda sanash va yopish */}
          <Card className="overflow-hidden">
            <CardContent className="space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                    {formatDate(date)}
                  </h2>
                  {data.places.length > 1 ? null : (
                    <p className="text-sm text-muted-foreground">{placeName(data.place)}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  {data.places.length > 1 ? (
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-muted-foreground">
                        {t("finance.cashClose.placeLabel")}
                      </label>
                      <Select
                        value={data.place.id}
                        onValueChange={(v) => {
                          setPlaceId(v);
                          setDraft(null);
                        }}
                      >
                        <SelectTrigger className="h-9 w-[240px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {sortMoneyPlaces(data.places.map((p) => ({ ...p, mine: !!p.mine }))).map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {placeName(p)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                  {canClose && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9"
                      disabled={busy}
                      onClick={() => setSendOpen(true)}
                    >
                      <Send className="size-3.5" />
                      {t("cashboxes.send")}
                    </Button>
                  )}
                </div>
              </div>

              {isClosed && data.record && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/10 px-4 py-3 text-sm">
                  <div className="flex items-center gap-2 text-foreground">
                    <Lock className="size-4 shrink-0" />
                    <span>
                      {t("finance.cashClose.closedBanner", {
                        name: data.record.closedByName ?? "—",
                        time: data.record.closedAt
                          ? formatDateTime(data.record.closedAt)
                          : "—",
                      })}
                    </span>
                  </div>
                  {isAdmin && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => setReopenConfirmOpen(true)}
                    >
                      <Unlock className="size-3.5" />
                      {t("finance.cashClose.reopen")}
                    </Button>
                  )}
                </div>
              )}

              {!canClose && !isClosed && (
                <InfoCallout tone="info">
                  {t("finance.cashClose.viewOnly")}
                </InfoCallout>
              )}

              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
                {/* Kun hisobi — ustun bo'lib o'qiladigan hisob-kitob: plitkalar
                    to'rida «= natija» alohida qatorga tushib, formula uzilardi. */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">
                    {t("finance.cashClose.statementTitle")}
                  </h3>
                  <dl className="divide-y divide-border/60 rounded-xl border border-border/60">
                    <StatementRow
                      label={t("finance.cashClose.openingBalance")}
                      value={formatMoney(data.openingBalance)}
                    />
                    <StatementRow
                      sign="+"
                      label={t("finance.cashClose.cashIn")}
                      value={formatMoney(data.cashIn)}
                    />
                    {Number(data.transfersIn) > 0 && (
                      <StatementRow
                        sign="+"
                        label={t("finance.cashClose.transfersIn")}
                        value={formatMoney(data.transfersIn)}
                      />
                    )}
                    <StatementRow
                      sign="−"
                      label={t("finance.cashClose.expenses")}
                      value={formatMoney(data.expensesTotal)}
                    />
                    <StatementRow
                      sign="−"
                      label={t("finance.cashClose.salaryPaid")}
                      value={formatMoney(data.salaryPaid)}
                    />
                    {Number(data.transfersOut) > 0 && (
                      <StatementRow
                        sign="−"
                        label={t("finance.cashClose.transfersOut")}
                        value={formatMoney(data.transfersOut)}
                      />
                    )}
                    {Number(data.refunds) > 0 && (
                      <StatementRow
                        sign="−"
                        label={t("finance.cashClose.refunds")}
                        value={formatMoney(data.refunds)}
                      />
                    )}
                    <div className="flex items-baseline justify-between gap-3 rounded-b-xl bg-primary/10 px-4 py-3.5">
                      <dt className="text-sm font-semibold">
                        {t("finance.cashClose.netCash")}
                      </dt>
                      <dd
                        className={cn(
                          "text-xl font-bold tabular-nums tracking-tight",
                          expected < -0.005 && "text-destructive",
                        )}
                      >
                        {formatMoney(data.netCashExpected)}
                      </dd>
                    </div>
                  </dl>
                  <p className="text-xs text-muted-foreground">
                    {t("finance.cashClose.formulaHint")}
                  </p>
                  {expected < -0.005 && (
                    <InfoCallout tone="warning" size="sm">
                      {t("finance.cashClose.negativeExpected")}{" "}
                      <Link to="/finance/cashboxes" className="font-medium underline underline-offset-2">
                        {t("finance.cashClose.toCashboxes")}
                      </Link>
                    </InfoCallout>
                  )}
                </div>

                {/* Sanash va yopish */}
                <div className="space-y-3 rounded-xl bg-sidebar-accent p-4 dark:bg-secondary">
                  <h3 className="text-sm font-semibold">
                    {t("finance.cashClose.countTitle")}
                  </h3>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("finance.cashClose.countedLabel")}
                    </label>
                    <MoneyInput
                      value={countedInput}
                      onChange={setCountedInput}
                      disabled={isClosed || busy || !canClose}
                      className="h-11 bg-card text-lg font-semibold tabular-nums"
                    />
                    {!hasCounted && (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {t("finance.cashClose.countedHint")}
                      </p>
                    )}
                  </div>

                  {hasCounted && (
                    <div
                      className={cn(
                        "rounded-lg px-3 py-2.5",
                        displayDiff === 0
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                          : displayDiff! > 0
                            ? "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                            : "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300",
                      )}
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-xs font-medium opacity-80">
                          {t("finance.cashClose.diffLabel")}
                        </span>
                        <span className="text-lg font-semibold tabular-nums">
                          {`${displayDiff! > 0 ? "+" : ""}${formatMoney(displayDiff!)}`}
                        </span>
                      </div>
                      <p className="text-xs opacity-80">
                        {displayDiff === 0
                          ? t("finance.cashClose.diffOk")
                          : displayDiff! > 0
                            ? t("finance.cashClose.diffSurplus")
                            : t("finance.cashClose.diffShortage")}
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("finance.cashClose.noteLabel")}
                    </label>
                    <Input
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      disabled={isClosed || busy || !canClose}
                      placeholder={t("finance.cashClose.notePlaceholder")}
                      className="bg-card"
                    />
                  </div>

                  {!isClosed && canClose && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        className="flex-1"
                        disabled={!hasCounted || busy}
                        onClick={() => setCloseConfirmOpen(true)}
                      >
                        <Lock className="size-3.5" />
                        {t("finance.cashClose.closeDay")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!hasCounted || busy}
                        onClick={() => submit(false)}
                      >
                        {t("finance.cashClose.saveDraft")}
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {isClosed && displayDiff != null && displayDiff !== 0 && (
                <InfoCallout tone="info">
                  {t("finance.cashClose.diffRecorded")}
                </InfoCallout>
              )}
            </CardContent>
          </Card>

          {data.pending.count > 0 && (
            <div className="flex flex-col gap-3 rounded-xl bg-amber-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:bg-amber-950/40">
              <div className="flex items-start gap-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <div>
                  <p className="font-medium text-amber-950 dark:text-amber-100">
                    {t("finance.cashClose.pendingWarn", {
                      count: data.pending.count,
                      amount: formatMoney(data.pending.total),
                    })}
                  </p>
                  <p className="mt-0.5 text-amber-900/70 dark:text-amber-200/70">
                    {t("finance.cashClose.pendingHint")}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" className="shrink-0">
                <Link to="/cash-handover">{t("nav.cashHandover")}</Link>
              </Button>
            </div>
          )}

          {/* Tasdiqlanmagan naqd chiqim: pul kassadan chiqqan, hisobda yo'q.
              Kun yopilgach tasdiqlab bo'lmaydi — shuning uchun oldindan. */}
          {data.pendingExpenses.count > 0 && (
            <div className="flex flex-col gap-3 rounded-xl bg-amber-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:bg-amber-950/40">
              <div className="flex items-start gap-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <div>
                  <p className="font-medium text-amber-950 dark:text-amber-100">
                    {t("finance.cashClose.pendingExpensesWarn", {
                      count: data.pendingExpenses.count,
                      amount: formatMoney(data.pendingExpenses.total),
                    })}
                  </p>
                  <p className="mt-0.5 text-amber-900/70 dark:text-amber-200/70">
                    {t("finance.cashClose.pendingExpensesHint")}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" className="shrink-0">
                <Link to="/finance/expenses?tab=queue">
                  {t("nav.expenses")}
                </Link>
              </Button>
            </div>
          )}

          {/* Tafsilot — oq shell, kulrang fonga qarama-qarshi */}
          <Tabs
            value={tab}
            onValueChange={(v) => setTab(v as DetailTab)}
            className="space-y-4"
          >
            <div className={cn(segmentTabsShell, "border-0")}>
              <TabsList className={cn(segmentTabsList, "flex-row justify-start overflow-x-auto")}>
                <TabsTrigger value="payments" className={tabTrigger}>
                  {t("finance.cashClose.tabPayments")}
                  <span className={segmentTabsCountBadge}>
                    {data.payments.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="expenses" className={tabTrigger}>
                  {t("finance.cashClose.tabExpenses")}
                  <span className={segmentTabsCountBadge}>
                    {data.expenses.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="salary" className={tabTrigger}>
                  {t("finance.cashClose.tabSalary")}
                  <span className={segmentTabsCountBadge}>
                    {data.salaryPayments.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="transfers" className={tabTrigger}>
                  {t("finance.cashClose.tabTransfers")}
                  <span className={segmentTabsCountBadge}>
                    {data.transfers.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="pending" className={tabTrigger}>
                  {t("finance.cashClose.tabPending")}
                  <span className={segmentTabsCountBadge}>
                    {data.pending.count}
                  </span>
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="payments" className="mt-0">
              <DetailCard>
                <DetailTable
                  empty={t("finance.cashClose.noPayments")}
                  headers={[
                    t("finance.cashClose.order"),
                    t("finance.cashClose.customer"),
                    t("finance.income.method"),
                    t("finance.cashClose.payType"),
                    t("finance.income.amount"),
                    t("finance.cashClose.time"),
                  ]}
                  rows={data.payments.map((p) => [
                    `#${p.orderNumber}`,
                    p.customerName ?? "—",
                    methodLabel(p.paymentMethod),
                    typeLabel(p.type),
                    formatMoney(p.amount),
                    formatDateTime(p.confirmedAt ?? p.createdAt),
                  ])}
                />
              </DetailCard>
            </TabsContent>

            <TabsContent value="expenses" className="mt-0">
              <DetailCard>
                <DetailTable
                  empty={t("finance.cashClose.noExpenses")}
                  headers={[
                    t("expenses.fields.category"),
                    t("expenses.fields.note"),
                    t("finance.income.amount"),
                    t("common.fields.status"),
                    t("finance.cashClose.time"),
                  ]}
                  rows={[
                    ...data.expenses.map((e) => [
                      catLabel(e.category),
                      e.note ?? "—",
                      formatMoney(e.amount),
                      t("expenses.status.approved"),
                      formatDateTime(e.spentAt),
                    ]),
                    // Tasdiqlanmaganlari ham shu yerda — aks holda kassir
                    // farqning sababini ro'yxatdan topa olmasdi.
                    ...data.pendingExpenses.items.map((e) => [
                      catLabel(e.category),
                      e.note ?? "—",
                      formatMoney(e.amount),
                      t("expenses.status.pending"),
                      formatDateTime(e.spentAt),
                    ]),
                  ]}
                />
              </DetailCard>
            </TabsContent>

            <TabsContent value="salary" className="mt-0 space-y-3">
              <div className="flex justify-end">
                <Button asChild variant="outline" size="sm">
                  <Link to="/payroll/accounts">
                    {t("finance.cashClose.goToAccounts")}
                  </Link>
                </Button>
              </div>
              <DetailCard>
                <DetailTable
                  empty={t("finance.cashClose.noSalary")}
                  headers={[
                    t("payroll.table.worker"),
                    t("finance.cashClose.payType"),
                    t("finance.income.amount"),
                    t("finance.cashClose.time"),
                  ]}
                  rows={data.salaryPayments.map((s) => [
                    s.workerName,
                    s.type === "advance"
                      ? t("payroll.accounts.advance")
                      : t("payroll.accounts.settlement"),
                    formatMoney(s.amount),
                    formatDateTime(s.paidAt),
                  ])}
                />
              </DetailCard>
            </TabsContent>

            <TabsContent value="transfers" className="mt-0">
              <DetailCard>
                <DetailTable
                  empty={t("finance.cashClose.noTransfers")}
                  headers={[
                    t("cashboxes.col.route"),
                    t("cashboxes.col.by"),
                    t("finance.income.amount"),
                    t("finance.cashClose.time"),
                  ]}
                  rows={data.transfers.map((tr) => [
                    <span key="r" className="inline-flex flex-wrap items-center gap-1.5">
                      {placeName(tr.from)}
                      <ArrowRight className="size-3.5 text-muted-foreground" />
                      {placeName(tr.to)}
                    </span>,
                    tr.createdByName ?? "—",
                    <span key="a" className={tr.direction === "in" ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}>
                      {`${tr.direction === "in" ? "+" : "−"}${formatMoney(tr.amount)}`}
                    </span>,
                    tr.resolvedAt ? formatDateTime(tr.resolvedAt) : "—",
                  ])}
                />
              </DetailCard>
            </TabsContent>

            <TabsContent value="pending" className="mt-0">
              <DetailCard>
                <DetailTable
                  empty={t("finance.cashClose.noPending")}
                  headers={[
                    t("finance.cashClose.order"),
                    t("finance.cashClose.customer"),
                    t("finance.income.method"),
                    t("cashHandover.driver"),
                    t("finance.income.amount"),
                    t("finance.cashClose.time"),
                  ]}
                  rows={data.pendingPayments.map((p) => [
                    `#${p.orderNumber}`,
                    p.customerName ?? "—",
                    methodLabel(p.paymentMethod),
                    p.collectedByName ?? "—",
                    formatMoney(p.amount),
                    formatDateTime(p.createdAt),
                  ])}
                />
              </DetailCard>
            </TabsContent>
          </Tabs>
        </div>
      )}

      <ConfirmDialog
        open={closeConfirmOpen}
        onOpenChange={setCloseConfirmOpen}
        title={t("finance.cashClose.confirmCloseTitle")}
        description={t("finance.cashClose.confirmCloseDesc", {
          date: formatDate(date),
          counted: formatMoney(counted),
          diff:
            displayDiff == null
              ? "—"
              : `${displayDiff > 0 ? "+" : ""}${formatMoney(displayDiff)}`,
        })}
        confirmLabel={t("finance.cashClose.closeDay")}
        confirmVariant="default"
        isLoading={saveMutation.isPending}
        onConfirm={() => submit(true)}
      />

      <ConfirmDialog
        open={reopenConfirmOpen}
        onOpenChange={setReopenConfirmOpen}
        title={t("finance.cashClose.confirmReopenTitle")}
        description={t("finance.cashClose.confirmReopenDesc", {
          date: formatDate(date),
        })}
        confirmLabel={t("finance.cashClose.reopen")}
        confirmVariant="default"
        isLoading={reopenMutation.isPending}
        onConfirm={handleReopen}
      />

      <MoneyTransferDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        places={sortMoneyPlaces(moneyPlaces ?? [])}
        fromId={data?.place.id ?? null}
      />
    </div>
  );
}

/** Kun hisobining bitta qatori: ishora · nom · summa. */
function StatementRow({
  sign,
  label,
  value,
}: {
  sign?: "+" | "−";
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
      <dt className="flex items-baseline gap-2 text-sm text-muted-foreground">
        <span
          className={cn(
            "w-3 text-center font-semibold",
            sign === "+" && "text-emerald-600 dark:text-emerald-400",
            sign === "−" && "text-red-600 dark:text-red-400",
          )}
        >
          {sign ?? ""}
        </span>
        {label}
      </dt>
      <dd className="text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function DetailCard({ children }: { children: React.ReactNode }) {
  return <Card className="overflow-hidden">{children}</Card>;
}

function DetailTable({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  if (!rows.length) {
    return (
      <p className="px-6 py-12 text-center text-sm text-muted-foreground">
        {empty}
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {headers.map((h, i) => (
              <TableHead
                key={h}
                className={i === headers.length - 2 ? "text-right" : undefined}
              >
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, idx) => (
            <TableRow key={idx}>
              {row.map((cell, i) => (
                <TableCell
                  key={i}
                  className={cn(
                    i === 0 && "font-medium",
                    i === headers.length - 2 &&
                      "text-right font-semibold tabular-nums",
                    i === headers.length - 1 && "text-muted-foreground",
                  )}
                >
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
