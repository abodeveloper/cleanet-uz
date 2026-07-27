import { Link } from 'react-router-dom';
import { HandCoins, Percent } from 'lucide-react';
import { useFinanceSummary, type WaiverRecord } from '@/modules/reports';
import { PageHeader, PaginatedListView, ListToolbar, DateRangeFilter, DateRangeChips, TableIndexHead, TableIndexCell } from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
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
import { FinanceSummaryCard } from './FinanceSummaryCard';

export function WaiversPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data: summary } = useFinanceSummary();
  const { search, setSearch, filters, setFilters, params, hasActiveFilters, clearAll } =
    useListFilters({ period: '', dateFrom: '', dateTo: '' });
  const dateRangeValue = { period: filters.period, dateFrom: filters.dateFrom, dateTo: filters.dateTo };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('finance.waivers.title')}
        description={t('finance.waivers.description')}
        icon={HandCoins}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <FinanceSummaryCard
          icon={HandCoins}
          label={t('finance.summary.waived')}
          value={formatMoney(summary?.totalWaived ?? 0)}
          tone="amber"
        />
        <FinanceSummaryCard
          icon={Percent}
          label={t('finance.summary.waiverCount')}
          value={String(summary?.waiverCount ?? 0)}
          tone="violet"
        />
      </div>

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('orders.searchPlaceholder')}
        dateFilter={<DateRangeFilter value={dateRangeValue} onChange={setFilters} />}
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <DateRangeChips value={dateRangeValue} onChange={setFilters} />

      <PaginatedListView<WaiverRecord>
        queryKey={['reports', 'finance', 'waivers', params]}
        url="/reports/finance/waivers"
        params={params}
        emptyTitle={t('finance.waivers.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(waivers, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <TableHead>{t('finance.waivers.order')}</TableHead>
                <TableHead>{t('common.fields.customer')}</TableHead>
                <TableHead>{t('finance.waivers.amount')}</TableHead>
                <TableHead>{t('finance.waivers.reason')}</TableHead>
                <TableHead>{t('finance.waivers.performedBy')}</TableHead>
                <TableHead className="whitespace-nowrap">{t('common.fields.createdAt')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {waivers.map((w, index) => (
                <TableRow key={w.id}>
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell>
                    <Link
                      to={`/orders/${w.orderId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      #{w.orderNumber}
                    </Link>
                  </TableCell>
                  <TableCell>{w.customerName ?? '—'}</TableCell>
                  <TableCell>
                    <span className="font-semibold tabular-nums text-amber-600">
                      {formatMoney(w.amount)}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-[280px] text-sm text-muted-foreground">
                    {w.reason ?? '—'}
                  </TableCell>
                  <TableCell className="text-sm">{w.performedByName ?? '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(w.createdAt)}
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
