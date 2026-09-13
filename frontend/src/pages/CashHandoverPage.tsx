import { useMemo, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  CreditCard,
  Receipt,
  Smartphone,
  User,
  Users,
} from "lucide-react";
import {
  useConfirmHandover,
  useResolveDigitalHandover,
  useConfirmDriverHandover,
  usePendingHandovers,
} from "@/modules/payments";
import {
  PageHeader,
  EmptyState,
  ListToolbar,
  ConfirmDialog,
  DateRangeFilter,
} from "@/components/common";
import { HandoverConfirmDialog } from "@/components/payments/HandoverConfirmDialog";
import { TaskCardOrderRef } from "@/pages/tasks/taskCardParts";
import { Pagination } from "@/modules/pagination/components/Pagination";
import { useListFilters } from "@/hooks/useListFilters";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatMoney } from "@/lib/utils";
import { mediaUrl } from "@/lib/media-url";
import {
  isInstantInDateRangeBounds,
  resolveDateRangeBounds,
} from "@/lib/resolve-date-range";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import type { PendingHandoverPayment } from "@/modules/payments";
import { FinanceSummaryCard } from "@/pages/finance/FinanceSummaryCard";

const PAGE_SIZE = 10;

function methodIcon(method: string) {
  if (method === "cash") return Banknote;
  if (method === "click") return Smartphone;
  return CreditCard;
}

function methodTone(method: string) {
  if (method === "cash") {
    return "border-amber-200/80 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-100";
  }
  if (method === "click") {
    return "border-sky-200/80 bg-sky-50 text-sky-900 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-sky-100";
  }
  return "border-violet-200/80 bg-violet-50 text-violet-900 dark:border-violet-800/50 dark:bg-violet-950/40 dark:text-violet-100";
}

function HandoverSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-3 sm:p-3.5">
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-9 rounded-md" />
                <div className="space-y-2">
                  <Skeleton className="h-3 w-20 rounded-full" />
                  <Skeleton className="h-5 w-24 rounded-md" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {Array.from({ length: 2 }).map((_, i) => (
        <Card key={i} className="overflow-hidden">
          <div className="border-b bg-muted/20 px-4 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-lg" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-36 rounded-full" />
                  <Skeleton className="h-3 w-24 rounded-full" />
                </div>
              </div>
              <Skeleton className="h-9 w-36 rounded-md" />
            </div>
          </div>
          <div className="space-y-3 bg-muted/10 p-4">
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/** Bitta buyurtma ostidagi tender qatorlari. */
function OrderHandoverBlock({
  orderId,
  orderNumber,
  customerName,
  payments,
  onConfirm,
  isConfirming,
  methodLabel,
}: {
  orderId: string;
  orderNumber: number;
  customerName?: string | null;
  payments: PendingHandoverPayment[];
  onConfirm: (p: PendingHandoverPayment) => void;
  isConfirming: boolean;
  methodLabel: (method: string) => string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const orderTotal = payments.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <section className="overflow-hidden rounded-lg border border-border/80 bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 bg-muted/30 px-4 py-3">
        <div className="min-w-0 flex-1">
          <TaskCardOrderRef
            orderNumber={orderNumber}
            customerName={customerName ?? "—"}
            orderHref={`/orders/${orderId}`}
          />
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">
            {t("cashHandover.orderDue")}
          </p>
          <p className="text-sm font-semibold tabular-nums">
            {formatMoney(String(orderTotal))}
          </p>
        </div>
      </header>

      <ul className="divide-y divide-border/60">
        {payments.map((payment) => {
          const Icon = methodIcon(payment.paymentMethod);
          const isCash = payment.paymentMethod === "cash";
          return (
            <li
              key={payment.id}
              className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_7.5rem_auto] sm:items-center sm:gap-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-md border",
                    methodTone(payment.paymentMethod),
                  )}
                >
                  <Icon className="size-3.5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium">
                    {methodLabel(payment.paymentMethod)}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                    <span>{formatDateTime(payment.createdAt)}</span>
                    {payment.receiptUrl ? (
                      <a
                        href={mediaUrl(payment.receiptUrl) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        <Receipt className="size-3.5" />
                        {t("cashHandover.viewReceipt")}
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>

              <p className="text-sm font-semibold tabular-nums sm:text-right">
                {formatMoney(payment.amount)}
              </p>

              <Button
                size="sm"
                variant={isCash ? "default" : "outline"}
                className="w-full shrink-0 sm:w-auto sm:justify-self-end"
                onClick={() => onConfirm(payment)}
                disabled={isConfirming}
              >
                <CheckCircle2 className="size-3.5" />
                {isCash
                  ? t("cashHandover.acceptCash")
                  : t("cashHandover.confirm")}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function DriverHandoverCard({
  payments,
}: {
  payments: PendingHandoverPayment[];
}) {
  const { t } = useTranslation();
  const { paymentMethods } = useLabels();
  const confirmHandover = useConfirmHandover();
  const resolveDigital = useResolveDigitalHandover();
  const confirmDriverHandover = useConfirmDriverHandover();
  const [open, setOpen] = useState(false);
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
  const [confirmSingle, setConfirmSingle] =
    useState<PendingHandoverPayment | null>(null);

  const driverId = payments[0]?.collectedBy?.id ?? "";
  const driverName = payments[0]?.collectedBy?.fullName ?? "—";
  const collectorRole = payments[0]?.collectedBy?.role;
  const roleLabel =
    collectorRole === "on_site_washer"
      ? t("cashHandover.collectorRole.on_site_washer")
      : collectorRole === "driver"
        ? t("cashHandover.collectorRole.driver")
        : null;
  const total = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const cashTotal = payments
    .filter((p) => p.paymentMethod === "cash")
    .reduce((s, p) => s + Number(p.amount), 0);
  const nonCashCount = payments.filter(
    (p) => p.paymentMethod !== "cash",
  ).length;

  const orderGroups = useMemo(() => {
    const map = new Map<string, PendingHandoverPayment[]>();
    for (const p of payments) {
      const key = p.order.id;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    return [...map.values()].sort(
      (a, b) => (a[0]?.order.orderNumber ?? 0) - (b[0]?.order.orderNumber ?? 0),
    );
  }, [payments]);

  const methodLabel = (method: string) =>
    paymentMethods.find((m) => m.value === method)?.label ?? method;

  return (
    <>
      <Card className="overflow-hidden shadow-[var(--shadow-card)]">
        <div className="border-b border-border/60 bg-muted/20 px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background text-muted-foreground">
                <User className="size-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="truncate text-base font-semibold">
                    {driverName}
                  </CardTitle>
                  {roleLabel ? (
                    <Badge variant="muted" className="font-normal">
                      {roleLabel}
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("cashHandover.driverMeta", {
                    orders: String(orderGroups.length),
                  })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {cashTotal > 0 ? (
                <div className="rounded-md border border-border/70 bg-background px-3 py-2 text-xs">
                  <span className="text-muted-foreground">
                    {t("payment.cash")}
                  </span>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {formatMoney(String(cashTotal))}
                  </p>
                </div>
              ) : null}
              {nonCashCount > 0 ? (
                <div className="rounded-md border border-border/70 bg-background px-3 py-2 text-xs">
                  <span className="text-muted-foreground">
                    {t("cashHandover.summary.nonCash")}
                  </span>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {t("cashHandover.nonCashCount", {
                      count: String(nonCashCount),
                    })}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-3 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between xl:border-0 xl:pt-0">
              <div className="sm:text-right">
                <p className="text-xs text-muted-foreground">
                  {t("cashHandover.summary.totalAmount")}
                </p>
                <p className="text-base font-semibold tabular-nums">
                  {formatMoney(String(total))}
                </p>
              </div>
              <Button
                size="sm"
                className="w-full shrink-0 sm:w-auto"
                onClick={() => setConfirmAllOpen(true)}
                disabled={
                  confirmDriverHandover.isPending ||
                  !driverId ||
                  cashTotal <= 0
                }
              >
                <CheckCircle2 className="size-4" />
                {t("cashHandover.confirmAll")}
              </Button>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 border-b border-border/60 bg-background px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted/20 sm:px-5"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          <span className="truncate text-left">
            {open
              ? t("cashHandover.hideDetails")
              : t("cashHandover.showDetails", {
                  orders: String(orderGroups.length),
                  total: formatMoney(String(total)),
                })}
          </span>
          {open ? (
            <ChevronUp className="size-4 shrink-0" />
          ) : (
            <ChevronDown className="size-4 shrink-0" />
          )}
        </button>

        {open ? (
          <CardContent className="space-y-3 bg-muted/10 p-3 sm:p-4">
            {orderGroups.map((group) => {
              const first = group[0]!;
              return (
                <OrderHandoverBlock
                  key={first.order.id}
                  orderId={first.order.id}
                  orderNumber={first.order.orderNumber}
                  customerName={first.order.customer?.fullName}
                  payments={group}
                  onConfirm={setConfirmSingle}
                  isConfirming={confirmHandover.isPending}
                  methodLabel={methodLabel}
                />
              );
            })}
          </CardContent>
        ) : null}
      </Card>

      <ConfirmDialog
        open={confirmAllOpen}
        onOpenChange={setConfirmAllOpen}
        title={t("cashHandover.confirmAllTitle")}
        description={t("cashHandover.confirmAllDriverDesc", {
          driver: driverName,
          total: formatMoney(String(cashTotal)),
          count: String(
            payments.filter((p) => p.paymentMethod === "cash").length,
          ),
        })}
        confirmLabel={t("cashHandover.confirmAll")}
        confirmVariant="default"
        isLoading={confirmDriverHandover.isPending}
        onConfirm={() =>
          confirmDriverHandover.mutate(driverId, {
            onSuccess: () => setConfirmAllOpen(false),
          })
        }
      />

      {confirmSingle ? (
        <HandoverConfirmDialog
          open={!!confirmSingle}
          onOpenChange={(v) => {
            if (!v) setConfirmSingle(null);
          }}
          orderNumber={confirmSingle.order.orderNumber}
          fullAmount={confirmSingle.amount}
          paymentMethod={confirmSingle.paymentMethod}
          customerName={confirmSingle.order.customer?.fullName}
          receiptUrl={mediaUrl(confirmSingle.receiptUrl)}
          isLoading={
            confirmHandover.isPending || resolveDigital.isPending
          }
          onConfirmCash={(acceptedAmount) => {
            confirmHandover.mutate(
              {
                paymentId: confirmSingle.id,
                amount: acceptedAmount,
              },
              { onSuccess: () => setConfirmSingle(null) },
            );
          }}
          onResolveDigital={(payload) => {
            resolveDigital.mutate(
              {
                paymentId: confirmSingle.id,
                ...payload,
              },
              { onSuccess: () => setConfirmSingle(null) },
            );
          }}
        />
      ) : null}
    </>
  );
}

export function CashHandoverPage() {
  const { t } = useTranslation();
  const { data: payments, isLoading } = usePendingHandovers();
  const filters = useListFilters(
    { driver: "", period: "", dateFrom: "", dateTo: "" },
    300,
    undefined,
    { persistSearchInUrl: true },
  );
  const [page, setPage] = useState(1);

  const dateRangeValue = {
    period: filters.filters.period,
    dateFrom: filters.filters.dateFrom,
    dateTo: filters.filters.dateTo,
  };
  const dateBounds = useMemo(
    () => resolveDateRangeBounds(dateRangeValue),
    [dateRangeValue.period, dateRangeValue.dateFrom, dateRangeValue.dateTo],
  );

  const driverOptions = useMemo(() => {
    if (!payments?.length) return [];
    const seen = new Map<string, string>();
    for (const p of payments) {
      const name = p.collectedBy?.fullName;
      const id = p.collectedBy?.id;
      if (name && id && !seen.has(id)) seen.set(id, name);
    }
    return [...seen.entries()].map(([, name]) => ({
      value: name,
      label: name,
    }));
  }, [payments]);

  const allGroups = useMemo(() => {
    if (!payments?.length) return [];

    const search = filters.params.search?.toLowerCase();
    const driverFilter = filters.filters.driver;

    const filtered = payments.filter((p) => {
      if (driverFilter && p.collectedBy?.fullName !== driverFilter)
        return false;
      if (!isInstantInDateRangeBounds(p.createdAt, dateBounds)) return false;
      if (!search) return true;
      const hay = [
        String(p.order.orderNumber),
        p.order.customer?.fullName,
        p.order.customer?.phoneNumber,
        p.collectedBy?.fullName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(search);
    });

    const map = new Map<string, PendingHandoverPayment[]>();
    for (const p of filtered) {
      const key = p.collectedBy?.id ?? "unknown";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }

    return [...map.values()].sort((a, b) => {
      const nameA = a[0]?.collectedBy?.fullName ?? "";
      const nameB = b[0]?.collectedBy?.fullName ?? "";
      return nameA.localeCompare(nameB);
    });
  }, [
    payments,
    filters.filters.driver,
    filters.params.search,
    dateBounds,
  ]);

  const totalGroups = allGroups.length;
  const totalPages = Math.max(1, Math.ceil(totalGroups / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedGroups = allGroups.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const handleFilterChange = (setter: () => void) => {
    setter();
    setPage(1);
  };

  const paginationMeta = {
    total: totalGroups,
    page: safePage,
    limit: PAGE_SIZE,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };

  const summary = useMemo(() => {
    const flat = allGroups.flat();
    const cash = flat
      .filter((p) => p.paymentMethod === "cash")
      .reduce((s, p) => s + Number(p.amount), 0);
    const nonCash = flat
      .filter((p) => p.paymentMethod !== "cash")
      .reduce((s, p) => s + Number(p.amount), 0);
    const orderIds = new Set(flat.map((p) => p.order.id));
    return {
      totalAmount: flat.reduce((sum, p) => sum + Number(p.amount), 0),
      cash,
      nonCash,
      drivers: allGroups.length,
      orders: orderIds.size,
      payments: flat.length,
    };
  }, [allGroups]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t("cashHandover.title")}
          description={t("cashHandover.description")}
          icon={Banknote}
        />
        <HandoverSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("cashHandover.title")}
        description={t("cashHandover.description")}
        icon={Banknote}
      />

      {payments?.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FinanceSummaryCard
            icon={Banknote}
            label={t("cashHandover.summary.totalAmount")}
            value={formatMoney(String(summary.totalAmount))}
            tone="amber"
            hint={t("cashHandover.summary.totalHint")}
          />
          <FinanceSummaryCard
            icon={Banknote}
            label={t("cashHandover.summary.cash")}
            value={formatMoney(String(summary.cash))}
            tone="green"
            hint={t("cashHandover.summary.cashHint")}
          />
          <FinanceSummaryCard
            icon={Smartphone}
            label={t("cashHandover.summary.nonCash")}
            value={formatMoney(String(summary.nonCash))}
            tone="blue"
            hint={t("cashHandover.summary.nonCashHint")}
          />
          <FinanceSummaryCard
            icon={Users}
            label={t("cashHandover.summary.drivers")}
            value={String(summary.drivers)}
            tone="violet"
            footer={
              <p className="text-xs text-muted-foreground">
                {t("cashHandover.summary.ordersCount", {
                  count: String(summary.orders),
                })}
              </p>
            }
          />
        </div>
      ) : null}

      {payments?.length ? (
        <ListToolbar
          search={filters.search}
          onSearchChange={(v) => handleFilterChange(() => filters.setSearch(v))}
          searchPlaceholder={t("cashHandover.searchPlaceholder")}
          dateFilter={
            <DateRangeFilter
              value={dateRangeValue}
              onChange={(value) =>
                handleFilterChange(() => filters.setFilters(value))
              }
              label={t("common.dateFilter.byPayment")}
            />
          }
          filters={
            driverOptions.length
              ? [
                  {
                    key: "driver",
                    label: t("cashHandover.filters.driver"),
                    value: filters.filters.driver,
                    options: driverOptions,
                    onChange: (value) =>
                      handleFilterChange(() =>
                        filters.setFilter("driver", value),
                      ),
                  },
                ]
              : undefined
          }
          onClear={() => handleFilterChange(() => filters.clearAll())}
          showClear={filters.hasActiveFilters}
        />
      ) : null}

      {!payments?.length ? (
        <EmptyState
          title={t("cashHandover.emptyTitle")}
          description={t("cashHandover.emptyDescription")}
          icon={ClipboardList}
        />
      ) : !allGroups.length ? (
        <EmptyState
          title={t("common.emptyFiltered.title")}
          description={t("common.emptyFiltered.description")}
        />
      ) : (
        <>
          <div className="space-y-4">
            {pagedGroups.map((group) => (
              <DriverHandoverCard
                key={group[0]?.collectedBy?.id ?? group[0]?.id}
                payments={group}
              />
            ))}
          </div>

          <Pagination meta={paginationMeta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
