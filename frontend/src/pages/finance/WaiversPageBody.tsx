import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Clock3, Eraser, History, Scale, SearchX, X } from 'lucide-react';
import {
  useApproveWaiverRequest,
  usePendingWaiverRequests,
  useRejectWaiverRequest,
  useStaffLiabilitiesSummary,
  useStaffLiabilityWorkers,
  type StaffLiabilityRow,
  type WaiverRequestRow,
} from '@/modules/payments';
import { queryKeys } from '@/api';
import { Pagination, usePaginatedQuery } from '@/modules/pagination';
import {
  ConfirmDialog,
  DateRangeFilter,
  EmptyState,
  ListToolbar,
  TableIndexCell,
  TableIndexHead,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WaiverTypeBadge } from '@/components/finance/WaiverTypeBadge';
import { WaiverRequestStatusCell } from '@/components/finance/WaiverRequestStatusCell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate, useLabels } from '@/i18n';
import { formatWaiverReason } from '@/lib/waiver-types';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { WaiversAppliedTab } from '@/pages/finance/WaiversAppliedTab';

export const WAIVERS_PAGE_TABS = [
  'queue',
  'liabilities',
  'applied',
  'history',
] as const;
export type WaiversPageTab = (typeof WAIVERS_PAGE_TABS)[number];

function roleLabel(
  role: string,
  labels: ReturnType<typeof useLabels>,
): string {
  const map = labels.roles as Record<string, string>;
  return map[role] ?? role;
}

function HistoryTable({
  rows,
  rowOffset,
  roleNameFor,
}: {
  rows: WaiverRequestRow[];
  rowOffset: number;
  roleNameFor: (role: string) => string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableIndexHead />
            <TableHead>{t('finance.waivers.order')}</TableHead>
            <TableHead>{t('common.fields.customer')}</TableHead>
            <TableHead>{t('finance.waivers.amount')}</TableHead>
            <TableHead>{t('common.fields.status')}</TableHead>
            <TableHead className="hidden md:table-cell">
              {t('finance.waivers.performedBy')}
            </TableHead>
            <TableHead className="hidden lg:table-cell">
              {t('waiverRequests.reviewedBy')}
            </TableHead>
            <TableHead className="hidden sm:table-cell whitespace-nowrap">
              {t('waiverRequests.reviewedAt')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={row.id}>
              <TableIndexCell index={index} rowOffset={rowOffset} />
              <TableCell>
                <Link
                  to={`/orders/${row.orderId}`}
                  className="font-medium tabular-nums text-primary hover:underline"
                >
                  #{row.orderNumber ?? '—'}
                </Link>
              </TableCell>
              <TableCell>{row.customerName ?? '—'}</TableCell>
              <TableCell>
                <span className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                  {formatMoney(Number(row.amount))}
                </span>
              </TableCell>
              <TableCell>
                <WaiverRequestStatusCell
                  status={row.status}
                  rejectReason={row.rejectReason}
                />
              </TableCell>
              <TableCell className="hidden text-sm md:table-cell">
                <p className="font-medium">{row.requestedByName ?? '—'}</p>
                <p className="text-xs text-muted-foreground">
                  {roleNameFor(row.requestedByRole)}
                </p>
              </TableCell>
              <TableCell className="hidden text-sm lg:table-cell">
                {row.reviewedByName ?? '—'}
              </TableCell>
              <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground sm:table-cell">
                {row.reviewedAt ? formatDateTime(row.reviewedAt) : '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function QueueTable({
  rows,
  busy,
  onApprove,
  onReject,
  roleNameFor,
}: {
  rows: WaiverRequestRow[];
  busy: boolean;
  onApprove: (row: WaiverRequestRow) => void;
  onReject: (id: string) => void;
  roleNameFor: (role: string) => string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableIndexHead />
            <TableHead>{t('finance.waivers.order')}</TableHead>
            <TableHead>{t('common.fields.customer')}</TableHead>
            <TableHead>{t('finance.waivers.amount')}</TableHead>
            <TableHead>{t('finance.waivers.type')}</TableHead>
            <TableHead className="hidden lg:table-cell">
              {t('finance.waivers.reason')}
            </TableHead>
            <TableHead className="hidden md:table-cell">
              {t('finance.waivers.performedBy')}
            </TableHead>
            <TableHead className="hidden sm:table-cell whitespace-nowrap">
              {t('common.fields.createdAt')}
            </TableHead>
            <TableHead className="sticky right-0 z-10 w-0 bg-muted/40 text-right whitespace-nowrap backdrop-blur-sm dark:bg-muted/20">
              {t('common.fields.actions')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={row.id}>
              <TableIndexCell index={index} rowOffset={0} />
              <TableCell>
                <Link
                  to={`/orders/${row.orderId}`}
                  className="font-medium tabular-nums text-primary hover:underline"
                >
                  #{row.orderNumber ?? '—'}
                </Link>
              </TableCell>
              <TableCell>{row.customerName ?? '—'}</TableCell>
              <TableCell>
                <span className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                  {formatMoney(Number(row.amount))}
                </span>
              </TableCell>
              <TableCell>
                <WaiverTypeBadge type={row.waiveType} />
              </TableCell>
              <TableCell className="hidden max-w-[240px] text-sm text-muted-foreground lg:table-cell">
                {formatWaiverReason(row.waiveType, row.reason, t)}
              </TableCell>
              <TableCell className="hidden text-sm md:table-cell">
                <p className="font-medium">{row.requestedByName ?? '—'}</p>
                <p className="text-xs text-muted-foreground">
                  {roleNameFor(row.requestedByRole)}
                </p>
              </TableCell>
              <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground sm:table-cell">
                {formatDateTime(row.createdAt)}
              </TableCell>
              <TableCell className="sticky right-0 z-10 bg-card text-right whitespace-nowrap dark:bg-card">
                <div className="inline-flex items-center justify-end gap-1">
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => onApprove(row)}
                    className="gap-1.5"
                  >
                    <Check className="size-3.5 shrink-0" />
                    <span className="hidden min-[480px]:inline">
                      {t('waiverRequests.approve')}
                    </span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => onReject(row.id)}
                    className="gap-1.5"
                  >
                    <X className="size-3.5 shrink-0" />
                    <span className="hidden min-[480px]:inline">
                      {t('waiverRequests.reject')}
                    </span>
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function LiabilitiesTable({
  rows,
  rowOffset,
}: {
  rows: StaffLiabilityRow[];
  rowOffset: number;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableIndexHead />
            <TableHead>{t('staffLiabilities.worker')}</TableHead>
            <TableHead>{t('finance.waivers.order')}</TableHead>
            <TableHead>{t('common.fields.customer')}</TableHead>
            <TableHead>{t('finance.waivers.amount')}</TableHead>
            <TableHead className="hidden lg:table-cell">
              {t('myPenalties.rejectReason')}
            </TableHead>
            <TableHead className="hidden sm:table-cell whitespace-nowrap">
              {t('common.fields.createdAt')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={row.id}>
              <TableIndexCell index={index} rowOffset={rowOffset} />
              <TableCell className="font-medium">{row.workerName ?? '—'}</TableCell>
              <TableCell>
                <Link
                  to={`/orders/${row.orderId}`}
                  className="tabular-nums text-primary hover:underline"
                >
                  #{row.orderNumber ?? '—'}
                </Link>
              </TableCell>
              <TableCell>{row.customerName ?? '—'}</TableCell>
              <TableCell>
                <span className="font-semibold tabular-nums text-destructive">
                  {formatMoney(Number(row.amount))}
                </span>
              </TableCell>
              <TableCell className="hidden max-w-[240px] text-sm text-muted-foreground lg:table-cell">
                {row.rejectReason ?? '—'}
              </TableCell>
              <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground sm:table-cell">
                {formatDateTime(row.createdAt)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

type Props = {
  tab: WaiversPageTab;
  onTabChange: (tab: WaiversPageTab) => void;
};

/** Kechishlar sahifasi ichidagi tablar: tasdiq, jarimalar, kechilganlar, tarix. */
export function WaiversPageBody({ tab, onTabChange }: Props) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { data, isLoading } = usePendingWaiverRequests();
  const summaryQ = useStaffLiabilitiesSummary();
  const workersQ = useStaffLiabilityWorkers(tab === 'liabilities');
  const historyQ = usePaginatedQuery<WaiverRequestRow>(
    queryKeys.payments.waiverRequestHistory,
    '/payments/waiver-requests/history',
  );
  const {
    search: liabilitySearch,
    setSearch: setLiabilitySearch,
    filters: liabilityFilters,
    setFilter: setLiabilityFilter,
    setFilters: setLiabilityFilters,
    params: liabilityParams,
    hasActiveFilters: liabilityHasFilters,
    clearAll: clearLiabilityFilters,
  } = useListFilters(
    {
      workerId: '',
      period: '',
      dateFrom: '',
      dateTo: '',
    },
    300,
    undefined,
    { keyPrefix: 'liab_' },
  );
  const liabilityDateRange = {
    period: liabilityFilters.period,
    dateFrom: liabilityFilters.dateFrom,
    dateTo: liabilityFilters.dateTo,
  };
  const liabilitiesQ = usePaginatedQuery<StaffLiabilityRow>(
    queryKeys.payments.staffLiabilities,
    '/payments/staff-liabilities',
    { params: liabilityParams, enabled: tab === 'liabilities' },
  );
  const approve = useApproveWaiverRequest();
  const reject = useRejectWaiverRequest();
  const [approveTarget, setApproveTarget] = useState<WaiverRequestRow | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const liabilityRows = liabilitiesQ.data;
  const liabilityTotal = summaryQ.data?.totalAmount ?? 0;
  const liabilityCount = summaryQ.data?.totalCount ?? 0;
  const historyTotal = historyQ.meta?.total ?? 0;

  const pendingTotal = useMemo(
    () => (data ?? []).reduce((sum, row) => sum + Number(row.amount), 0),
    [data],
  );

  const actionBusy = approve.isPending || reject.isPending;
  const loading = isLoading || summaryQ.isLoading;
  const historyRowOffset = ((historyQ.page ?? 1) - 1) * (historyQ.limit ?? 10);
  const liabilitiesRowOffset =
    ((liabilitiesQ.page ?? 1) - 1) * (liabilitiesQ.limit ?? 10);

  const submitReject = async () => {
    if (!rejectId || !rejectReason.trim()) return;
    await reject.mutateAsync({
      id: rejectId,
      rejectReason: rejectReason.trim(),
    });
    setRejectId(null);
    setRejectReason('');
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-18 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <FinanceSummaryCard
          icon={Clock3}
          label={t('waiverRequests.summaryPendingCount')}
          value={String(data?.length ?? 0)}
          tone="amber"
          hint={t('waiverRequests.summaryPendingCountHint')}
        />
        <FinanceSummaryCard
          icon={Eraser}
          label={t('waiverRequests.summaryPendingAmount')}
          value={formatMoney(pendingTotal)}
          tone="amber"
          hint={t('waiverRequests.summaryPendingAmountHint')}
        />
        <FinanceSummaryCard
          icon={Scale}
          label={t('staffLiabilities.summaryTotal')}
          value={formatMoney(liabilityTotal)}
          tone={liabilityTotal > 0 ? 'red' : 'default'}
          hint={t('staffLiabilities.summaryTotalHint')}
          footer={
            liabilityCount > 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('staffLiabilities.totalCount', {
                  count: liabilityCount,
                })}
              </p>
            ) : null
          }
        />
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => onTabChange(value as WaiversPageTab)}
        className="space-y-4"
      >
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="queue" className={segmentTabsTrigger}>
              <Clock3 className="size-4 shrink-0 opacity-70" />
              {t('finance.waivers.tabQueue')}
              {(data?.length ?? 0) > 0 ? (
                <span className={segmentTabsCountBadge}>{data?.length}</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="liabilities" className={segmentTabsTrigger}>
              <Scale className="size-4 shrink-0 opacity-70" />
              {t('finance.waivers.tabLiabilities')}
              {liabilityCount > 0 ? (
                <span className={segmentTabsCountBadge}>{liabilityCount}</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="applied" className={segmentTabsTrigger}>
              <Eraser className="size-4 shrink-0 opacity-70" />
              {t('finance.waivers.tabApplied')}
            </TabsTrigger>
            <TabsTrigger value="history" className={segmentTabsTrigger}>
              <History className="size-4 shrink-0 opacity-70" />
              {t('finance.waivers.tabHistory')}
              {historyTotal > 0 ? (
                <span className={segmentTabsCountBadge}>{historyTotal}</span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="queue" className="mt-0">
          {!data?.length ? (
            <EmptyState
              icon={Eraser}
              title={t('waiverRequests.empty')}
              description={t('waiverRequests.emptyHint')}
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <QueueTable
                  rows={data}
                  busy={actionBusy}
                  onApprove={setApproveTarget}
                  onReject={(id) => {
                    setRejectId(id);
                    setRejectReason('');
                  }}
                  roleNameFor={(role) => roleLabel(role, labels)}
                />
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="liabilities" className="mt-0 space-y-4">
          <ListToolbar
            search={liabilitySearch}
            onSearchChange={setLiabilitySearch}
            searchPlaceholder={t('staffLiabilities.searchPlaceholder')}
            dateFilter={
              <DateRangeFilter
                value={liabilityDateRange}
                onChange={setLiabilityFilters}
              />
            }
            filters={[
              {
                key: 'workerId',
                label: t('staffLiabilities.worker'),
                value: liabilityFilters.workerId,
                options: (workersQ.data ?? []).map((w) => ({
                  value: w.id,
                  label: w.fullName,
                })),
                onChange: (value) => setLiabilityFilter('workerId', value),
              },
            ]}
          />
          {liabilitiesQ.isLoading && !liabilityRows.length ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : !liabilityRows.length ? (
            liabilityHasFilters ? (
              <EmptyState
                icon={SearchX}
                title={t('common.emptyFiltered.title')}
                description={t('common.emptyFiltered.description')}
                action={
                  <Button variant="outline" onClick={clearLiabilityFilters}>
                    {t('common.filters.clear')}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={Scale}
                title={t('staffLiabilities.empty')}
                description={t('staffLiabilities.emptyHint')}
              />
            )
          ) : (
            <Card>
              <CardContent className="space-y-4 p-0 pb-4">
                <LiabilitiesTable
                  rows={liabilityRows}
                  rowOffset={liabilitiesRowOffset}
                />
                {liabilitiesQ.meta ? (
                  <Pagination
                    meta={liabilitiesQ.meta}
                    onPageChange={liabilitiesQ.goToPage}
                    onLimitChange={liabilitiesQ.setLimit}
                    className="px-4"
                  />
                ) : null}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="applied" className="mt-0">
          <WaiversAppliedTab />
        </TabsContent>

        <TabsContent value="history" className="mt-0">
          {historyQ.isLoading && !historyQ.data.length ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : historyTotal === 0 ? (
            <EmptyState
              icon={History}
              title={t('waiverRequests.historyEmpty')}
              description={t('waiverRequests.historyEmptyHint')}
            />
          ) : (
            <Card>
              <CardContent className="space-y-4 p-0 pb-4">
                <HistoryTable
                  rows={historyQ.data}
                  rowOffset={historyRowOffset}
                  roleNameFor={(role) => roleLabel(role, labels)}
                />
                {historyQ.meta ? (
                  <Pagination
                    meta={historyQ.meta}
                    onPageChange={historyQ.goToPage}
                    onLimitChange={historyQ.setLimit}
                    className="px-4"
                  />
                ) : null}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={approveTarget !== null}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
        title={t('waiverRequests.approveTitle')}
        description={t('waiverRequests.approveDesc', {
          amount: formatMoney(Number(approveTarget?.amount ?? 0)),
          order: approveTarget?.orderNumber ?? '—',
          customer: approveTarget?.customerName ?? '—',
        })}
        confirmLabel={t('waiverRequests.approve')}
        confirmVariant="default"
        isLoading={approve.isPending}
        onConfirm={() => {
          if (!approveTarget) return;
          approve.mutate(approveTarget.id, {
            onSuccess: () => setApproveTarget(null),
          });
        }}
      />

      <Dialog open={!!rejectId} onOpenChange={(open) => !open && setRejectId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('waiverRequests.rejectTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <p className="rounded-lg border border-amber-200/70 bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
              {t('waiverRequests.rejectHint')}
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {t('waiverRequests.rejectReasonLabel')}
                <span className="text-destructive"> *</span>
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder={t('waiverRequests.rejectReasonPlaceholder')}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectId(null)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={!rejectReason.trim() || reject.isPending}
              onClick={submitReject}
            >
              {t('waiverRequests.rejectConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
