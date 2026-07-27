import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  ClipboardList,
  CreditCard,
  ExternalLink,
  Receipt,
  Smartphone,
} from 'lucide-react';
import { useMyPendingHandovers } from '@/modules/payments';
import type { PendingHandoverPayment } from '@/modules/payments';
import { PageHeader, EmptyState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, formatMoney } from '@/lib/utils';
import { mediaUrl } from '@/lib/media-url';
import { formatPhoneOrDash } from '@/lib/phone';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';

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

function PageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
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
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}

export function DriverMyCashPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { paymentMethods } = useLabels();
  const { data: payments, isLoading } = useMyPendingHandovers();

  const methodLabel = (method: string) =>
    paymentMethods.find((m) => m.value === method)?.label ?? method;

  const summary = useMemo(() => {
    const list = payments ?? [];
    const cash = list
      .filter((p) => p.paymentMethod === 'cash')
      .reduce((s, p) => s + Number(p.amount), 0);
    const nonCash = list
      .filter((p) => p.paymentMethod !== 'cash')
      .reduce((s, p) => s + Number(p.amount), 0);
    return {
      cash,
      nonCash,
      total: cash + nonCash,
      lines: list.length,
    };
  }, [payments]);

  const orderGroups = useMemo(() => {
    const list = payments ?? [];
    const map = new Map<string, PendingHandoverPayment[]>();
    for (const p of list) {
      const key = p.order.id;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    return [...map.values()].sort(
      (a, b) => (b[0]?.createdAt ?? '').localeCompare(a[0]?.createdAt ?? ''),
    );
  }, [payments]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t('driverCash.title')}
          description={t('driverCash.description')}
          icon={Banknote}
        />
        <PageSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('driverCash.title')}
        description={t('driverCash.description')}
        icon={Banknote}
      />

      {(payments?.length ?? 0) > 0 ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <FinanceSummaryCard
            icon={Banknote}
            label={t('driverCash.summary.cash')}
            value={formatMoney(String(summary.cash))}
            tone="amber"
            hint={t('driverCash.summary.cashHint')}
          />
          <FinanceSummaryCard
            icon={Smartphone}
            label={t('driverCash.summary.nonCash')}
            value={formatMoney(String(summary.nonCash))}
            tone="blue"
            hint={t('driverCash.summary.nonCashHint')}
          />
          <FinanceSummaryCard
            icon={ClipboardList}
            label={t('driverCash.summary.lines')}
            value={String(summary.lines)}
            tone="teal"
            footer={
              <p className="text-xs text-muted-foreground">
                {t('driverCash.summary.ordersCount', {
                  count: String(orderGroups.length),
                })}
              </p>
            }
          />
        </div>
      ) : null}

      {summary.cash > 0 ? (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/35 dark:text-amber-100">
          <p className="font-medium">{t('driverCash.cashBannerTitle')}</p>
          <p className="mt-0.5 text-amber-800/90 dark:text-amber-200/85">
            {t('driverCash.cashBannerDesc', {
              amount: formatMoney(String(summary.cash)),
            })}
          </p>
        </div>
      ) : null}

      {!payments?.length ? (
        <EmptyState
          title={t('driverCash.emptyTitle')}
          description={t('driverCash.emptyDescription')}
          icon={Banknote}
          action={
            <Button asChild variant="outline">
              <Link to="/tasks">{t('dashboard.action.myTasks')}</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {orderGroups.map((group) => {
            const first = group[0]!;
            const orderTotal = group.reduce((s, p) => s + Number(p.amount), 0);
            return (
              <Card key={first.order.id} className="overflow-hidden shadow-[var(--shadow-card)]">
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 border-b bg-muted/20 p-4 sm:p-5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">
                        <Link
                          to={`/orders/${first.order.id}`}
                          className="inline-flex items-center gap-1.5 transition-colors hover:text-primary"
                        >
                          #{first.order.orderNumber}
                          <ExternalLink className="size-3.5 opacity-60" />
                        </Link>
                      </CardTitle>
                      <span className="truncate text-sm font-medium text-foreground">
                        {first.order.customer?.fullName ?? '—'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatPhoneOrDash(first.order.customer?.phoneNumber)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {t('driverCash.orderDue')}
                    </p>
                    <p className="text-lg font-bold tabular-nums">
                      {formatMoney(String(orderTotal))}
                    </p>
                  </div>
                </CardHeader>

                <CardContent className="divide-y p-0">
                  {group.map((payment) => {
                    const Icon = methodIcon(payment.paymentMethod);
                    const isCash = payment.paymentMethod === 'cash';
                    return (
                      <div
                        key={payment.id}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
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
                                className={cn(
                                  'border font-medium',
                                  methodTone(payment.paymentMethod),
                                )}
                              >
                                {methodLabel(payment.paymentMethod)}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                {isCash
                                  ? t('driverCash.status.cashPending')
                                  : t('driverCash.status.confirmPending')}
                              </span>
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
                        <p className="text-lg font-bold tabular-nums tracking-tight sm:text-right">
                          {formatMoney(payment.amount)}
                        </p>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
