import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { HandCoins, Percent } from 'lucide-react';
import {
  useFinanceSummary,
  useWaiverCharts,
  useWaiverPerformers,
  type WaiverRecord,
} from '@/modules/reports';
import {
  PaginatedListView,
  ListToolbar,
  DateRangeFilter,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ChartCard, ChartEmpty, DonutChart, VBarChart } from '@/components/charts';
import { formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { dictFor } from '@/i18n/resources';
import type { Locale } from '@/i18n/types';
import { FulfillmentModeBadge } from '@/components/orders/FulfillmentModeBadge';
import { WaiverTypeBadge } from '@/components/finance/WaiverTypeBadge';
import { isWaiverTypeId, WAIVER_TYPE_IDS, formatWaiverReason } from '@/lib/waiver-types';
import { FinanceSummaryCard } from './FinanceSummaryCard';

function formatWaiverMonthLabel(month: string, locale: Locale): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  const monthName = dictFor(locale).date.months[m - 1] ?? month;
  return `${monthName} ${y}`;
}

/** Kechilgan summalar hisoboti — filtr, grafik va ro‘yxat. */
export function WaiversAppliedTab() {
  const { t } = useTranslation();
  const { formatDateTime, locale } = useFormatDate();
  const { data: summary } = useFinanceSummary();
  const { data: performers } = useWaiverPerformers();
  const { search, setSearch, filters, setFilter, setFilters, params, hasActiveFilters, clearAll } =
    useListFilters({
      fulfillmentMode: '',
      waiveType: '',
      performedById: '',
      period: '',
      dateFrom: '',
      dateTo: '',
    });
  const dateRangeValue = {
    period: filters.period,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
  };
  const { data: charts } = useWaiverCharts(params);

  const typeSlices = useMemo(() => {
    const totals = new Map(
      (charts?.byType ?? []).map((r) => [r.type, Number(r.total)]),
    );
    const known = WAIVER_TYPE_IDS.map((id, i) => ({
      label: t(`waiver.types.${id}` as 'waiver.types.other'),
      value: totals.get(id) ?? 0,
      colorVar: `var(--c${(i % 8) + 1})`,
    }));
    const unset = totals.get('none') ?? 0;
    known.push({
      label: t('finance.waivers.typeUnset'),
      value: unset,
      colorVar: `var(--c${(WAIVER_TYPE_IDS.length % 8) + 1})`,
    });
    for (const [type, value] of totals) {
      if (type === 'none' || isWaiverTypeId(type)) continue;
      known.push({
        label: type,
        value,
        colorVar: `var(--c${(known.length % 8) + 1})`,
      });
    }
    return known;
  }, [charts?.byType, t]);

  const typeTotal = useMemo(
    () => typeSlices.reduce((sum, s) => sum + s.value, 0),
    [typeSlices],
  );

  const monthBars = useMemo(() => {
    const rows = charts?.byMonth ?? [];
    return rows.map((r, i) => ({
      label: formatWaiverMonthLabel(r.month, locale),
      value: Number(r.total),
      colorVar: `var(--c${(i % 8) + 1})`,
    }));
  }, [charts?.byMonth, locale]);

  const hasMonthData = monthBars.some((b) => b.value > 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <FinanceSummaryCard
          icon={HandCoins}
          label={t('finance.summary.waived')}
          value={formatMoney(summary?.totalWaived ?? 0)}
          tone="amber"
          hint={t('finance.summary.waivedHint')}
        />
        <FinanceSummaryCard
          icon={Percent}
          label={t('finance.summary.waiverCount')}
          value={String(summary?.waiverCount ?? 0)}
          tone="violet"
          hint={t('finance.summary.waiverCountHint')}
        />
      </div>

      <PaginatedListView<WaiverRecord>
        toolbar={
          <div className="space-y-3">
            <ListToolbar
              search={search}
              onSearchChange={setSearch}
              searchPlaceholder={t('orders.searchPlaceholder')}
              dateFilter={<DateRangeFilter value={dateRangeValue} onChange={setFilters} label={t('common.dateFilter.byCreated')} />}
              filters={[
                {
                  key: 'fulfillmentMode',
                  label: t('orders.filters.fulfillmentMode'),
                  value: filters.fulfillmentMode,
                  options: [
                    { value: 'workshop', label: t('fulfillmentMode.workshop') },
                    { value: 'on_site', label: t('fulfillmentMode.on_site') },
                  ],
                  onChange: (value) => setFilter('fulfillmentMode', value),
                },
                {
                  key: 'waiveType',
                  label: t('finance.waivers.type'),
                  value: filters.waiveType,
                  options: [
                    ...WAIVER_TYPE_IDS.map((id) => ({
                      value: id,
                      label: t(`waiver.types.${id}` as 'waiver.types.other'),
                    })),
                    { value: 'none', label: t('finance.waivers.typeUnset') },
                  ],
                  onChange: (value) => setFilter('waiveType', value),
                },
                {
                  key: 'performedById',
                  label: t('finance.waivers.performedBy'),
                  value: filters.performedById,
                  options: (performers ?? []).map((p) => ({
                    value: p.id,
                    label: p.fullName,
                  })),
                  onChange: (value) => setFilter('performedById', value),
                },
              ]}
              onClear={clearAll}
              showClear={hasActiveFilters}
            />

            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard
                title={t('finance.waivers.chartByType')}
                hint={t('finance.waivers.chartByTypeHint')}
              >
                {typeTotal > 0 ? (
                  <DonutChart
                    slices={typeSlices}
                    centerValue={formatMoney(typeTotal)}
                    centerLabel={t('finance.summary.waived')}
                    formatValue={(n) => formatMoney(n)}
                    legendBelow
                    legendIncludeZero
                  />
                ) : (
                  <ChartEmpty label={t('finance.waivers.empty')} />
                )}
              </ChartCard>
              <ChartCard
                title={t('finance.waivers.chartByMonth')}
                hint={t('finance.waivers.chartByMonthHint')}
              >
                {hasMonthData ? (
                  <VBarChart items={monthBars} formatValue={(n) => formatMoney(n)} />
                ) : (
                  <ChartEmpty label={t('finance.waivers.empty')} />
                )}
              </ChartCard>
            </div>
          </div>
        }
        queryKey={['reports', 'finance', 'waivers', params]}
        url="/reports/finance/waivers"
        params={params}
        emptyTitle={t('finance.waivers.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(waivers, { rowOffset }) => (
          <Table phone="cards" phoneHideEmpty>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <TableHead>{t('finance.waivers.order')}</TableHead>
                <TableHead>{t('orders.table.fulfillmentMode')}</TableHead>
                <TableHead>{t('common.fields.customer')}</TableHead>
                <TableHead>{t('finance.waivers.amount')}</TableHead>
                <TableHead>{t('finance.waivers.type')}</TableHead>
                <TableHead>{t('finance.waivers.reason')}</TableHead>
                <TableHead>{t('finance.waivers.performedBy')}</TableHead>
                <TableHead className="whitespace-nowrap">
                  {t('common.fields.createdAt')}
                </TableHead>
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
                      № {w.orderNumber}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <FulfillmentModeBadge mode={w.fulfillmentMode} short />
                  </TableCell>
                  <TableCell>{w.customerName ?? '—'}</TableCell>
                  <TableCell>
                    <span className="font-semibold tabular-nums text-amber-600">
                      {formatMoney(w.amount)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <WaiverTypeBadge type={w.waiveType} />
                  </TableCell>
                  <TableCell className="max-w-[280px] text-sm text-muted-foreground">
                    {formatWaiverReason(w.waiveType, w.reason, t)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {w.performedByName ?? '—'}
                  </TableCell>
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
