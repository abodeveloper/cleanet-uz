import { Link } from 'react-router-dom';
import {
  Banknote,
  Clock,
  CreditCard,
  XCircle,
} from 'lucide-react';
import {
  PageHeader,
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
 * Platforma obuna to‘lovlari — qaysi korxonadan qancha pul kelgani.
 *
 * Dashboard faqat jami summani ko‘rsatadi; bu yerda har bir to‘lov
 * qatori ko‘rinadi (Click, qo‘lda, bank…). Platformaning o‘z korxonasi
 * ro‘yxatga kirmaydi.
 */
export function PlatformPaymentsPage() {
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
    status: '',
    method: '',
    period: '',
    dateFrom: '',
    dateTo: '',
  });

  const summaryParams = {
    search: params.search,
    method: params.method,
    period: params.period,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
  };
  const { data: summary } = usePlatformPaymentsSummary(summaryParams);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('platformPayments.title')}
        description={t('platformPayments.description')}
        icon={Banknote}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('platformPayments.stats.paidAmount')}
          value={formatMoney(summary?.paidAmount ?? '0')}
          icon={Banknote}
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
                        to={`/companies/${row.companyId}`}
                        className="truncate font-medium text-primary hover:underline"
                      >
                        {row.companyName}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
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
                      {t(`subscription.methods.${row.method}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDate(row.periodStart)} — {formatDate(row.periodEnd)}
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
