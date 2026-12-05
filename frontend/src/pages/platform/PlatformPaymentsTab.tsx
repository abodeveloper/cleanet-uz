import { Link } from 'react-router-dom';
import {
  Banknote,
  Clock,
  CreditCard,
  XCircle,
} from 'lucide-react';
import {
  StatCard,
  PaginatedListView,
  ListToolbar,
  DateRangeFilter,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  PLATFORM_PAYMENT_KINDS,
  PLATFORM_PAYMENT_METHODS,
  PLATFORM_PAYMENT_STATUSES,
  type PlatformPaymentRow,
} from '@/modules/platform-payments';
import { usePlatformPaymentsSummary } from '@/modules/platform-payments/usePlatformPayments';
import { useListFilters } from '@/hooks/useListFilters';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';

const STATUS_VARIANT: Record<
  string,
  'success' | 'warning' | 'muted'
> = {
  paid: 'success',
  pending: 'warning',
  cancelled: 'muted',
};

/**
 * Cleanet'ga kelgan pul — qaysi korxonadan qancha: obuna to‘lovlari va SMS
 * balansini to‘ldirish bitta ro‘yxatda (2026-12-06, `PlatformPaymentsService`).
 * «Tariflar va obuna» sahifasining birinchi tabi (`PlatformBillingPage`).
 * Platformaning o‘z korxonasi ro‘yxatga kirmaydi.
 */
export function PlatformPaymentsTab() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();

  const {
    search,
    setSearch,
    filters,
    setFilter,
    setFilters,
    params,
    hasActiveFilters,
    clearAll,
  } = useListFilters({
    kind: '',
    status: '',
    method: '',
    period: '',
    dateFrom: '',
    dateTo: '',
  });

  const summaryParams = {
    kind: params.kind,
    search: params.search,
    method: params.method,
    period: params.period,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
  };
  const { data: summary } = usePlatformPaymentsSummary(summaryParams);

  return (
    <div className="space-y-4">

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('platformPayments.stats.paidAmount')}
          value={formatMoney(summary?.paidAmount ?? '0')}
          icon={Banknote}
          trend={
            summary?.paidByKind && !filters.kind
              ? t('platformPayments.stats.paidSplit', {
                  subscription: formatMoney(summary.paidByKind.subscription),
                  sms: formatMoney(summary.paidByKind.sms),
                })
              : undefined
          }
        />
        <StatCard
          label={t('platformPayments.stats.paidCount')}
          value={summary?.paidCount ?? 0}
          icon={CreditCard}
        />
        <StatCard
          label={t('platformPayments.stats.pendingCount')}
          value={summary?.pendingCount ?? 0}
          icon={Clock}
        />
        <StatCard
          label={t('platformPayments.stats.cancelledCount')}
          value={summary?.cancelledCount ?? 0}
          icon={XCircle}
        />
      </div>

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('platformPayments.searchPlaceholder')}
        dateFilter={
          <DateRangeFilter
            value={{
              period: filters.period,
              dateFrom: filters.dateFrom,
              dateTo: filters.dateTo,
            }}
            onChange={setFilters}
            label={t('common.dateFilter.byPayment')}
          />
        }
        filters={[
          {
            key: 'kind',
            label: t('platformPayments.kind.label'),
            value: filters.kind,
            options: PLATFORM_PAYMENT_KINDS.map((kind) => ({
              value: kind,
              label: t(`platformPayments.kind.${kind}`),
            })),
            onChange: (value) => setFilter('kind', value),
          },
          {
            key: 'status',
            label: t('common.fields.status'),
            value: filters.status,
            options: PLATFORM_PAYMENT_STATUSES.map((status) => ({
              value: status,
              label: t(`subscription.invoiceStatus.${status}`),
            })),
            onChange: (value) => setFilter('status', value),
          },
          {
            key: 'method',
            label: t('common.fields.paymentMethod'),
            value: filters.method,
            options: PLATFORM_PAYMENT_METHODS.map((method) => ({
              value: method,
              label: t(`subscription.methods.${method}`),
            })),
            onChange: (value) => setFilter('method', value),
          },
        ]}
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <PaginatedListView<PlatformPaymentRow>
        queryKey={['platform', 'payments', params]}
        url="/platform/payments"
        params={params}
        emptyTitle={t('platformPayments.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(rows, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <TableHead>{t('common.fields.company')}</TableHead>
                <TableHead>{t('platformPayments.kind.label')}</TableHead>
                <TableHead>{t('subscription.fields.amount')}</TableHead>
                <TableHead>{t('common.fields.status')}</TableHead>
                <TableHead>{t('common.fields.paymentMethod')}</TableHead>
                <TableHead>{t('subscription.fields.period')}</TableHead>
                <TableHead className="whitespace-nowrap">
                  {t('subscription.fields.paidAt')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={row.id}>
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell className="max-w-[16rem]">
                    {row.companyName ? (
                      <Link
                        to={`/companies/${row.companyId}${row.kind === 'sms' ? '?tab=subscription' : ''}`}
                        className="truncate font-medium text-primary hover:underline"
                      >
                        {row.companyName}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.kind === 'sms' ? 'info' : 'muted'}>
                      {t(`platformPayments.kind.${row.kind}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-medium tabular-nums">
                    {formatMoney(row.amount)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[row.status] ?? 'muted'}>
                      {t(`subscription.invoiceStatus.${row.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="muted">
                      {row.method === 'manual'
                        ? t('platformPayments.manual')
                        : t(`subscription.methods.${row.method}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {row.periodStart && row.periodEnd
                      ? `${formatDate(row.periodStart)} — ${formatDate(row.periodEnd)}`
                      : t('platformPayments.smsBalance')}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {row.paidAt ? formatDateTime(row.paidAt) : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>
    </div>
  );
}
