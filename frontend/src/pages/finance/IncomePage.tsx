import { Link } from 'react-router-dom';
import { TrendingUp, Banknote, Smartphone,
} from 'lucide-react';
import { useFinanceSummary, useIncomeRecorders, type IncomeRecord } from '@/modules/reports';
import { PageHeader, PaginatedListView, ListToolbar, DateRangeFilter, TableIndexHead, TableIndexCell } from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { StatusBadge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';
import { FulfillmentModeBadge } from '@/components/orders/FulfillmentModeBadge';
import { FinanceSummaryCard } from './FinanceSummaryCard';

export function IncomePage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { paymentMethods } = useLabels();
  const { data: summary } = useFinanceSummary();
  const { data: recorders } = useIncomeRecorders();
  const { search, setSearch, filters, setFilter, setFilters, params, hasActiveFilters, clearAll } =
    useListFilters({
      recordedById: '',
      paymentMethod: '',
      fulfillmentMode: '',
      period: '',
      dateFrom: '',
      dateTo: ''});
  const dateRangeValue = { period: filters.period, dateFrom: filters.dateFrom, dateTo: filters.dateTo };

  const methodLabel = (method: string) =>
    paymentMethods.find((m) => m.value === method)?.label ?? method;

  const statusLabels: Record<string, string> = {
    pending: t('finance.income.status.pending'),
    completed: t('finance.income.status.completed'),
    failed: t('finance.income.status.failed'),
    refunded: t('finance.income.status.refunded')};

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('finance.income.title')}
        description={t('finance.income.description')}
        icon={TrendingUp}
        help={(compact) => <StatusGlossaryDialog compact={compact} variant="payment" />}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <FinanceSummaryCard
          icon={TrendingUp}
          label={t('finance.income.totalIncome')}
          value={formatMoney(summary?.totalRevenue ?? 0)}
          tone="green"
        />
        <FinanceSummaryCard
          icon={Banknote}
          label={t('payment.cash')}
          value={formatMoney(summary?.revenueByMethod.cash ?? 0)}
          tone="amber"
        />
        <FinanceSummaryCard
          icon={Smartphone}
          label={t('payment.click')}
          value={formatMoney(summary?.revenueByMethod.click ?? 0)}
          tone="blue"
        />
        {Number(summary?.revenueByMethod.rahmat ?? 0) > 0 ? (
          <FinanceSummaryCard
            icon={Smartphone}
            label={t('payment.rahmat')}
            value={formatMoney(summary!.revenueByMethod.rahmat!)}
            tone="blue"
          />
        ) : null}
      </div>

      <PaginatedListView<IncomeRecord>
        toolbar={
          <ListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('orders.searchPlaceholder')}
            dateFilter={<DateRangeFilter value={dateRangeValue} onChange={setFilters} label={t('common.dateFilter.byPayment')} />}
            filters={[
              {
                key: 'paymentMethod',
                label: t('finance.income.method'),
                value: filters.paymentMethod,
                options: paymentMethods.map((m) => ({ value: m.value, label: m.label })),
                onChange: (value) => setFilter('paymentMethod', value)},
              {
                key: 'recordedById',
                label: t('finance.income.recordedBy'),
                value: filters.recordedById,
                options: (recorders ?? []).map((r) => ({ value: r.id, label: r.fullName })),
                onChange: (value) => setFilter('recordedById', value)},
              {
                key: 'fulfillmentMode',
                label: t('orders.filters.fulfillmentMode'),
                value: filters.fulfillmentMode,
                options: [
                  { value: 'workshop', label: t('fulfillmentMode.workshop') },
                  { value: 'on_site', label: t('fulfillmentMode.on_site') },
                ],
                onChange: (value) => setFilter('fulfillmentMode', value)},
            ]}
            onClear={clearAll}
            showClear={hasActiveFilters}
          />
        }
        queryKey={['reports', 'finance', 'income', params]}
        url="/reports/finance/income"
        params={params}
        emptyTitle={t('finance.income.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(rows, { rowOffset }) => (
          <Table phone="cards" phoneHideEmpty>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <TableHead>{t('finance.waivers.order')}</TableHead>
                <TableHead>{t('orders.table.fulfillmentMode')}</TableHead>
                <TableHead>{t('common.fields.customer')}</TableHead>
                <TableHead>{t('finance.income.amount')}</TableHead>
                <TableHead>{t('finance.income.method')}</TableHead>
                <TableHead>{t('finance.income.status.label')}</TableHead>
                <TableHead>{t('finance.income.collectedBy')}</TableHead>
                <TableHead>{t('finance.income.recordedBy')}</TableHead>
                <TableHead>{t('finance.income.confirmedBy')}</TableHead>
                <TableHead className="whitespace-nowrap">{t('common.fields.createdAt')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, index) => (
                <TableRow key={r.id}>
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell>
                    <Link
                      to={`/orders/${r.orderId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      № {r.orderNumber}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <FulfillmentModeBadge mode={r.fulfillmentMode} short />
                  </TableCell>
                  <TableCell>{r.customerName ?? '—'}</TableCell>
                  <TableCell>
                    <span className="font-semibold tabular-nums text-emerald-600">
                      {formatMoney(r.amount)}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm">{methodLabel(r.paymentMethod)}</TableCell>
                  <TableCell>
                    <StatusBadge status={r.status} labels={statusLabels} />
                  </TableCell>
                  <TableCell className="text-sm">{r.collectedByName ?? '—'}</TableCell>
                  <TableCell className="text-sm">{r.recordedByName ?? '—'}</TableCell>
                  <TableCell className="text-sm">
                    {r.confirmedByName ? (
                      <span className="inline-flex flex-col">
                        <span>{r.confirmedByName}</span>
                        {r.confirmedAt && (
                          <span className="text-xs text-muted-foreground">
                            {formatDateTime(r.confirmedAt)}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(r.createdAt)}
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
