import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  ClipboardList,
  CreditCard,
  Eraser,
  Receipt,
  Smartphone,
} from 'lucide-react';
import {
  useMyPendingHandovers,
  useMyWaiversPendingCount,
} from '@/modules/payments';
import type { PendingHandoverPayment } from '@/modules/payments';
import {
  PageHeader,
  EmptyState,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { MyWaiversTab } from '@/components/payments/MyWaiversTab';
import { TaskCardOrderRef } from '@/pages/tasks/taskCardParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn, formatMoney } from '@/lib/utils';
import { mediaUrl } from '@/lib/media-url';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';

const DRIVER_CASH_TABS = ['handover', 'waivers'] as const;
type DriverCashTab = (typeof DRIVER_CASH_TABS)[number];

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
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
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

function HandoverTab() {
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
    const orderIds = new Set(list.map((p) => p.order.id));
    return {
      cash,
      nonCash,
      orders: orderIds.size,
      payments: list.length,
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

  if (isLoading) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      {(payments?.length ?? 0) > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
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
            label={t('driverCash.summary.orders')}
            value={String(summary.orders)}
            tone="teal"
            footer={
              summary.payments > summary.orders ? (
                <p className="text-xs text-muted-foreground">
                  {t('driverCash.summary.paymentsHint', {
                    count: String(summary.payments),
                  })}
                </p>
              ) : null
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
              <Card
                key={first.order.id}
                className="overflow-hidden shadow-(--shadow-card)"
              >
                <div className="flex flex-col gap-3 border-b border-border/60 bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <TaskCardOrderRef
                    orderNumber={first.order.orderNumber}
                    customerName={first.order.customer?.fullName ?? '—'}
                    orderHref={`/orders/${first.order.id}`}
                    className="min-w-0 flex-1"
                  />
                  <div className="shrink-0 text-right">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {t('driverCash.orderDue')}
                    </p>
                    <p className="text-lg font-bold tabular-nums">
                      {formatMoney(String(orderTotal))}
                    </p>
                  </div>
                </div>

                <CardContent className="divide-y divide-border/40 p-0">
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
                        <p className="text-sm font-semibold tabular-nums tracking-tight text-foreground/90 sm:text-right">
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

export function DriverMyCashPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs(
    'tab',
    DRIVER_CASH_TABS,
    'handover' satisfies DriverCashTab,
  );
  const pendingWaivers = useMyWaiversPendingCount();
  const pendingWaiverCount = pendingWaivers.data ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('driverCash.title')}
        description={t('driverCash.pageDescription')}
        icon={Banknote}
      />

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as DriverCashTab)}
        className="space-y-4"
      >
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="handover" className={segmentTabsTrigger}>
              <Banknote className="size-3.5" />
              {t('driverCash.tabs.handover')}
            </TabsTrigger>
            <TabsTrigger value="waivers" className={segmentTabsTrigger}>
              <Eraser className="size-3.5" />
              {t('driverCash.tabs.waivers')}
              {pendingWaiverCount > 0 ? (
                <span className={segmentTabsCountBadge}>{pendingWaiverCount}</span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="handover" className="mt-0">
          <HandoverTab />
        </TabsContent>
        <TabsContent value="waivers" className="mt-0">
          <MyWaiversTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
