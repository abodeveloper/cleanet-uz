import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
} from 'lucide-react';
import {
  useConfirmHandover,
  useConfirmDriverHandover,
  usePendingHandovers,
} from '@/modules/payments';
import { PageHeader, EmptyState, ListToolbar, ConfirmDialog } from '@/components/common';
import { HandoverConfirmDialog } from '@/components/payments/HandoverConfirmDialog';
import { Pagination } from '@/modules/pagination/components/Pagination';
import { useListFilters } from '@/hooks/useListFilters';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, formatMoney } from '@/lib/utils';
import { mediaUrl } from '@/lib/media-url';
import { formatPhoneOrDash } from '@/lib/phone';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import type { PendingHandoverPayment } from '@/modules/payments';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';

const PAGE_SIZE = 10;

function methodIcon(method: string) {
  if (method === 'cash') return Banknote;
  if (method === 'click') return Smartphone;
  return CreditCard;
}

function methodTone(method: string) {
  if (method === 'cash') {
    return 'border-amber-200/80 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-100';
  }
  if (method === 'click') {
    return 'border-sky-200/80 bg-sky-50 text-sky-900 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-sky-100';
  }
  return 'border-violet-200/80 bg-violet-50 text-violet-900 dark:border-violet-800/50 dark:bg-violet-950/40 dark:text-violet-100';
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
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="size-11 rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-36 rounded-full" />
                  <Skeleton className="h-3 w-24 rounded-full" />
                </div>
              </div>
              <Skeleton className="h-9 w-40 rounded-md" />
            </div>
          </CardHeader>
          <div className="space-y-3 p-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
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
  customerPhone,
  payments,
  onConfirm,
  isConfirming,
  methodLabel,
}: {
  orderId: string;
  orderNumber: number;
  customerName?: string | null;
  customerPhone?: string | null;
  payments: PendingHandoverPayment[];
  onConfirm: (p: PendingHandoverPayment) => void;
  isConfirming: boolean;
  methodLabel: (method: string) => string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const orderTotal = payments.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-background">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 bg-muted/25 px-3.5 py-3 sm:px-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/orders/${orderId}`}
              className="inline-flex items-center rounded-md border border-border/70 bg-background px-2 py-0.5 text-sm font-semibold tabular-nums transition-colors hover:border-primary/40 hover:text-primary"
            >
              #{orderNumber}
            </Link>
            <Link
              to={`/orders/${orderId}`}
              className="truncate text-sm font-medium transition-colors hover:text-primary"
            >
              {customerName ?? '—'}
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">
            {formatPhoneOrDash(customerPhone)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            {t('cashHandover.orderDue')}
          </p>
          <p className="text-base font-bold tabular-nums">{formatMoney(String(orderTotal))}</p>
        </div>
      </div>

      <ul className="divide-y divide-border/60">
        {payments.map((payment) => {
          const Icon = methodIcon(payment.paymentMethod);
          const isCash = payment.paymentMethod === 'cash';
          return (
            <li
              key={payment.id}
              className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div
                  className={cn(
                    'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border',
                    methodTone(payment.paymentMethod),
                  )}
                >
                  <Icon className="size-4" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className={cn('border font-medium', methodTone(payment.paymentMethod))}
                    >
                      {methodLabel(payment.paymentMethod)}
                    </Badge>
                    {isCash ? (
                      <span className="text-[11px] text-muted-foreground">
                        {t('cashHandover.partialAllowed')}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>{formatDateTime(payment.createdAt)}</span>
                    {payment.receiptUrl ? (
                      <a
                        href={mediaUrl(payment.receiptUrl) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        <Receipt className="size-3.5" />
                        {t('cashHandover.viewReceipt')}
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-3">
                <p className="text-lg font-bold tabular-nums tracking-tight sm:min-w-[7.5rem] sm:text-right">
                  {formatMoney(payment.amount)}
                </p>
                <Button
                  size="sm"
                  variant={isCash ? 'default' : 'outline'}
                  className="w-full shrink-0 sm:w-auto"
                  onClick={() => onConfirm(payment)}
                  disabled={isConfirming}
                >
                  <CheckCircle2 className="size-3.5" />
                  {isCash
                    ? t('cashHandover.acceptCash')
                    : t('cashHandover.confirm')}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DriverHandoverCard({ payments }: { payments: PendingHandoverPayment[] }) {
  const { t } = useTranslation();
  const { paymentMethods } = useLabels();
  const confirmHandover = useConfirmHandover();
  const confirmDriverHandover = useConfirmDriverHandover();
  const [open, setOpen] = useState(true);
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
  const [confirmSingle, setConfirmSingle] = useState<PendingHandoverPayment | null>(null);

  const driverId = payments[0]?.collectedBy?.id ?? '';
  const driverName = payments[0]?.collectedBy?.fullName ?? '—';
  const collectorRole = payments[0]?.collectedBy?.role;
  const roleLabel =
    collectorRole === 'on_site_washer'
      ? t('cashHandover.collectorRole.on_site_washer')
      : collectorRole === 'driver'
        ? t('cashHandover.collectorRole.driver')
        : null;
  const total = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const cashTotal = payments
    .filter((p) => p.paymentMethod === 'cash')
    .reduce((s, p) => s + Number(p.amount), 0);
  const nonCashCount = payments.filter((p) => p.paymentMethod !== 'cash').length;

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
        <CardHeader className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <User className="size-5" />
              </div>
              <div className="min-w-0">
                <CardTitle className="truncate text-base sm:text-lg">{driverName}</CardTitle>
                {roleLabel ? (
                  <Badge variant="muted" className="mt-1 font-normal">
                    {roleLabel}
                  </Badge>
                ) : null}
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {t('cashHandover.driverMeta', {
                    orders: String(orderGroups.length),
                    lines: String(payments.length),
                  })}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {cashTotal > 0 ? (
                    <Badge
                      variant="outline"
                      className={cn('border font-normal', methodTone('cash'))}
                    >
                      {t('payment.cash')}: {formatMoney(String(cashTotal))}
                    </Badge>
                  ) : null}
                  {nonCashCount > 0 ? (
                    <Badge variant="muted" className="font-normal">
                      {t('cashHandover.nonCashCount', { count: String(nonCashCount) })}
                    </Badge>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex w-full flex-col gap-3 border-t border-border/60 pt-3 sm:w-auto sm:border-0 sm:pt-0">
              <div className="flex items-center justify-between gap-3 sm:block sm:text-right">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  {t('cashHandover.summary.totalAmount')}
                </p>
                <p className="text-2xl font-bold tabular-nums tracking-tight text-primary">
                  {formatMoney(String(total))}
                </p>
              </div>
              <Button
                size="sm"
                className="w-full shrink-0 sm:w-auto"
                onClick={() => setConfirmAllOpen(true)}
                disabled={confirmDriverHandover.isPending || !driverId}
              >
                <CheckCircle2 className="size-4" />
                {t('cashHandover.confirmAll')}
              </Button>
            </div>
          </div>
        </CardHeader>

        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 bg-muted/15 px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted/30 sm:px-5"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          <span className="truncate text-left">
            {open
              ? t('cashHandover.hideDetails')
              : t('cashHandover.showDetails', {
                  count: String(payments.length),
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
          <CardContent className="space-y-3 border-t p-3 sm:p-4">
            {orderGroups.map((group) => {
              const first = group[0]!;
              return (
                <OrderHandoverBlock
                  key={first.order.id}
                  orderId={first.order.id}
                  orderNumber={first.order.orderNumber}
                  customerName={first.order.customer?.fullName}
                  customerPhone={first.order.customer?.phoneNumber}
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
        title={t('cashHandover.confirmAllTitle')}
        description={t('cashHandover.confirmAllDriverDesc', {
          driver: driverName,
          total: formatMoney(String(total)),
          count: String(payments.length),
        })}
        confirmLabel={t('cashHandover.confirmAll')}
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
          isLoading={confirmHandover.isPending}
          onConfirm={(acceptedAmount) => {
            confirmHandover.mutate(
              {
                paymentId: confirmSingle.id,
                amount: acceptedAmount,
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
  const filters = useListFilters({ driver: '' }, 300, undefined, {
    persistSearchInUrl: true,
  });
  const [page, setPage] = useState(1);

  const driverOptions = useMemo(() => {
    if (!payments?.length) return [];
    const seen = new Map<string, string>();
    for (const p of payments) {
      const name = p.collectedBy?.fullName;
      const id = p.collectedBy?.id;
      if (name && id && !seen.has(id)) seen.set(id, name);
    }
    return [...seen.entries()].map(([, name]) => ({ value: name, label: name }));
  }, [payments]);

  const allGroups = useMemo(() => {
    if (!payments?.length) return [];

    const search = filters.params.search?.toLowerCase();
    const driverFilter = filters.filters.driver;

    const filtered = payments.filter((p) => {
      if (driverFilter && p.collectedBy?.fullName !== driverFilter) return false;
      if (!search) return true;
      const hay = [
        String(p.order.orderNumber),
        p.order.customer?.fullName,
        p.order.customer?.phoneNumber,
        p.collectedBy?.fullName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(search);
    });

    const map = new Map<string, PendingHandoverPayment[]>();
    for (const p of filtered) {
      const key = p.collectedBy?.id ?? 'unknown';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }

    return [...map.values()].sort((a, b) => {
      const nameA = a[0]?.collectedBy?.fullName ?? '';
      const nameB = b[0]?.collectedBy?.fullName ?? '';
      return nameA.localeCompare(nameB);
    });
  }, [payments, filters.filters.driver, filters.params.search]);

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
      .filter((p) => p.paymentMethod === 'cash')
      .reduce((s, p) => s + Number(p.amount), 0);
    const nonCash = flat
      .filter((p) => p.paymentMethod !== 'cash')
      .reduce((s, p) => s + Number(p.amount), 0);
    return {
      totalAmount: flat.reduce((sum, p) => sum + Number(p.amount), 0),
      cash,
      nonCash,
      drivers: allGroups.length,
      lines: flat.length,
    };
  }, [allGroups]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t('cashHandover.title')}
          description={t('cashHandover.description')}
          icon={Banknote}
        />
        <HandoverSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('cashHandover.title')}
        description={t('cashHandover.description')}
        icon={Banknote}
      />

      {payments?.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FinanceSummaryCard
            icon={Banknote}
            label={t('cashHandover.summary.totalAmount')}
            value={formatMoney(String(summary.totalAmount))}
            tone="amber"
            hint={t('cashHandover.summary.totalHint')}
          />
          <FinanceSummaryCard
            icon={Banknote}
            label={t('cashHandover.summary.cash')}
            value={formatMoney(String(summary.cash))}
            tone="green"
            hint={t('cashHandover.summary.cashHint')}
          />
          <FinanceSummaryCard
            icon={Smartphone}
            label={t('cashHandover.summary.nonCash')}
            value={formatMoney(String(summary.nonCash))}
            tone="blue"
            hint={t('cashHandover.summary.nonCashHint')}
          />
          <FinanceSummaryCard
            icon={Users}
            label={t('cashHandover.summary.drivers')}
            value={String(summary.drivers)}
            tone="violet"
            footer={
              <p className="text-xs text-muted-foreground">
                {t('cashHandover.summary.linesCount', {
                  count: String(summary.lines),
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
          searchPlaceholder={t('cashHandover.searchPlaceholder')}
          filters={
            driverOptions.length
              ? [
                  {
                    key: 'driver',
                    label: t('cashHandover.filters.driver'),
                    value: filters.filters.driver,
                    options: driverOptions,
                    onChange: (value) =>
                      handleFilterChange(() => filters.setFilter('driver', value)),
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
          title={t('cashHandover.emptyTitle')}
          description={t('cashHandover.emptyDescription')}
          icon={ClipboardList}
        />
      ) : !allGroups.length ? (
        <EmptyState title={t('common.search.noResults')} />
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
