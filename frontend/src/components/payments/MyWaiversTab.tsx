import { Link } from 'react-router-dom';
import { Clock3, Eraser, Scale } from 'lucide-react';
import {
  useMyLiabilitiesSummary,
  useMyPendingWaivers,
  useMyWaiversPendingCount,
  type StaffLiabilityRow,
  type WaiverRequestRow,
} from '@/modules/payments';
import { EmptyState, LoadingState } from '@/components/common';
import { WaiverTypeBadge } from '@/components/finance/WaiverTypeBadge';
import { PenaltyTypeBadge } from '@/components/finance/PenaltyTypeBadge';
import {
  WaiverRejectReasonNote,
  WaiverRequestStatusCell,
} from '@/components/finance/WaiverRequestStatusCell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatMoney } from '@/lib/utils';
import { formatWaiverReason } from '@/lib/waiver-types';
import { useTranslation, useFormatDate, useLabels } from '@/i18n';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { Pagination, usePaginatedQuery } from '@/modules/pagination';
import { queryKeys } from '@/api';

function roleName(
  role: string | null | undefined,
  labels: ReturnType<typeof useLabels>,
): string | null {
  if (!role) return null;
  const map = labels.roles as Record<string, string>;
  return map[role] ?? role;
}

function WaiverCard({ row }: { row: WaiverRequestRow }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (
    <Card className="overflow-hidden shadow-(--shadow-card)">
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/orders/${row.orderId}`}
                className="font-mono text-sm font-semibold text-primary hover:underline"
              >
                № {row.orderNumber ?? '—'}
              </Link>
              <span className="truncate text-sm font-medium">
                {row.customerName ?? '—'}
              </span>
            </div>
            {row.waiveType ? <WaiverTypeBadge type={row.waiveType} /> : null}
          </div>
          <div className="text-right">
            <p className="text-base font-bold tabular-nums">
              {formatMoney(Number(row.amount))}
            </p>
            <WaiverRequestStatusCell
              status={row.status}
              showRejectNote={false}
              className="mt-1"
            />
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          {formatWaiverReason(row.waiveType, row.reason, t)}
        </p>

        {row.status === 'rejected' && row.rejectReason ? (
          <WaiverRejectReasonNote reason={row.rejectReason} />
        ) : null}

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>{formatDateTime(row.createdAt)}</span>
          {row.reviewedAt ? (
            <span>
              {t('waiverRequests.reviewedBy')}: {row.reviewedByName ?? '—'},{' '}
              {formatDateTime(row.reviewedAt)}
            </span>
          ) : (
            <span>{t('driverCash.waivers.waitingReview')}</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function MyWaiversTab() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDateTime } = useFormatDate();
  const pendingQ = useMyPendingWaivers();
  const pendingCountQ = useMyWaiversPendingCount();
  const summaryQ = useMyLiabilitiesSummary();
  const historyQ = usePaginatedQuery<WaiverRequestRow>(
    queryKeys.payments.myWaiversHistory,
    '/payments/my-waivers/history',
  );
  const liabilitiesQ = usePaginatedQuery<StaffLiabilityRow>(
    queryKeys.payments.myLiabilities,
    '/payments/my-liabilities',
  );

  const loading =
    pendingQ.isLoading ||
    pendingCountQ.isLoading ||
    summaryQ.isLoading ||
    (historyQ.isLoading && !historyQ.data.length) ||
    (liabilitiesQ.isLoading && !liabilitiesQ.data.length);

  if (loading) {
    return <LoadingState kind="data" />;
  }

  const pending = pendingQ.data ?? [];
  const pendingCount = pendingCountQ.data ?? pending.length;
  const openTotal = summaryQ.data?.openTotal ?? 0;
  const history = historyQ.data;
  const liabilities = liabilitiesQ.data;
  const historyTotal = historyQ.meta?.total ?? 0;
  const liabilitiesTotal = liabilitiesQ.meta?.total ?? 0;
  const hasAnyData =
    pendingCount > 0 || historyTotal > 0 || liabilitiesTotal > 0;

  if (!hasAnyData) {
    return (
      <EmptyState
        title={t('driverCash.waivers.emptyTitle')}
        description={t('driverCash.waivers.emptyDescription')}
        icon={Eraser}
      />
    );
  }

  return (
    <div className="space-y-6">
      {(pendingCount > 0 || openTotal > 0) && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <FinanceSummaryCard
            icon={Clock3}
            label={t('driverCash.waivers.pendingCount')}
            value={String(pendingCount)}
            tone="amber"
            hint={t('driverCash.waivers.pendingHint')}
          />
          <FinanceSummaryCard
            icon={Scale}
            label={t('driverCash.waivers.openLiability')}
            value={formatMoney(openTotal)}
            tone="red"
            hint={t('myPay.liabilitiesPendingHint')}
          />
        </div>
      )}

      {pending.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">
            {t('driverCash.waivers.pendingTitle')}
          </h2>
          <div className="space-y-3">
            {pending.map((row) => (
              <WaiverCard key={row.id} row={row} />
            ))}
          </div>
        </section>
      ) : null}

      {historyTotal > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">
            {t('driverCash.waivers.historyTitle')}
          </h2>
          <div className="space-y-3 md:hidden">
            {history.map((row) => (
              <WaiverCard key={row.id} row={row} />
            ))}
          </div>
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('finance.waivers.order')}</TableHead>
                    <TableHead>{t('common.fields.customer')}</TableHead>
                    <TableHead>{t('finance.waivers.amount')}</TableHead>
                    <TableHead>{t('common.fields.status')}</TableHead>
                    <TableHead className="hidden lg:table-cell">
                      {t('waiverRequests.reviewedBy')}
                    </TableHead>
                    <TableHead>{t('common.fields.createdAt')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <Link
                          to={`/orders/${row.orderId}`}
                          className="font-medium tabular-nums text-primary hover:underline"
                        >
                          № {row.orderNumber ?? '—'}
                        </Link>
                      </TableCell>
                      <TableCell>{row.customerName ?? '—'}</TableCell>
                      <TableCell className="font-semibold tabular-nums">
                        {formatMoney(Number(row.amount))}
                      </TableCell>
                      <TableCell>
                        <WaiverRequestStatusCell
                          status={row.status}
                          rejectReason={row.rejectReason}
                        />
                      </TableCell>
                      <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                        {row.reviewedByName ?? '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDateTime(row.reviewedAt ?? row.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
          {historyQ.meta ? (
            <Pagination
              meta={historyQ.meta}
              onPageChange={historyQ.goToPage}
              onLimitChange={historyQ.setLimit}
            />
          ) : null}
        </section>
      ) : null}

      {liabilitiesTotal > 0 ? (
        <Card>
          <CardHeader className="border-b pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Scale className="size-4 text-destructive" />
              {t('myPay.liabilitiesTitle')}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {t('myPay.liabilitiesHint')}
            </p>
          </CardHeader>
          <CardContent className="space-y-4 p-0 pb-4">
            <div className="overflow-x-auto">
              <Table phone="cards" phoneHideEmpty>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('finance.waivers.order')}</TableHead>
                    <TableHead>{t('common.fields.customer')}</TableHead>
                    <TableHead>{t('finance.waivers.amount')}</TableHead>
                    <TableHead>{t('penaltyTypes.label')}</TableHead>
                    <TableHead>{t('waiverRequests.reviewedBy')}</TableHead>
                    <TableHead className="hidden sm:table-cell whitespace-nowrap">
                      {t('common.fields.createdAt')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {liabilities.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <Link
                          to={`/orders/${row.orderId}`}
                          className="font-medium tabular-nums text-primary hover:underline"
                        >
                          № {row.orderNumber ?? '—'}
                        </Link>
                      </TableCell>
                      <TableCell>{row.customerName ?? '—'}</TableCell>
                      <TableCell>
                        <span className="font-semibold tabular-nums text-destructive">
                          {formatMoney(Number(row.amount))}
                        </span>
                      </TableCell>
                      <TableCell>
                        <PenaltyTypeBadge type={row.penaltyType} />
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">
                          {row.reviewedByName ?? '—'}
                        </p>
                        {row.reviewedByRole ? (
                          <p className="text-xs text-muted-foreground">
                            {roleName(row.reviewedByRole, labels)}
                          </p>
                        ) : null}
                        {row.rejectReason ? (
                          <WaiverRejectReasonNote
                            reason={row.rejectReason}
                            className="mt-2 max-w-[14rem]"
                          />
                        ) : null}
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground sm:table-cell">
                        {formatDateTime(row.reviewedAt ?? row.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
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
      ) : null}
    </div>
  );
}
