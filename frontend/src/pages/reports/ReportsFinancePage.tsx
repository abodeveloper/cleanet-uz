import { useState } from 'react';
import {
  PieChart,
  TrendingUp,
  TrendingDown,
  Wallet,
  Percent,
  Coins,
  XCircle,
  Tag,
} from 'lucide-react';
import { PageHeader, LoadingState, DateRangeActiveBanner } from '@/components/common';
import { DateRangeFilter, type DateRangeValue } from '@/components/common/DateRangeFilter';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { SectionHeading } from '@/pages/dashboard/_components';
import { ChartCard, HBarChart, DonutChart, ChartEmpty } from '@/components/charts';
import { usePnlReport, useCashFlowReport } from '@/modules/reports';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { CsvExportButton } from '@/components/common/CsvExportButton';

export function ReportsFinancePage() {
  const { t } = useTranslation();
  const { expenseCategories, paymentMethods } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: '',
  });
  const { data, isLoading } = usePnlReport(range);
  const { data: cashFlow } = useCashFlowReport(range);

  const catLabel = (v: string) =>
    expenseCategories.find((c) => c.value === v)?.label ?? v;
  const methodLabel = (v: string) =>
    paymentMethods.find((m) => m.value === v)?.label ?? v;

  const expenseItems =
    data?.expensesByCategory
      .map((e) => ({ label: catLabel(e.category), value: Number(e.total) }))
      .sort((a, b) => b.value - a.value) ?? [];

  const methodSlices = data
    ? (['cash', 'click', 'terminal'] as const).map((m, i) => ({
        label: methodLabel(m),
        value: Number(data.incomeByMethod[m]),
        colorVar: `var(--c${i + 1})`,
      }))
    : [];

  const profitPositive = Number(data?.profit ?? 0) >= 0;

  const serviceBars =
    data?.revenueByService.map((s) => ({
      label: s.name,
      value: Number(s.revenue),
    })) ?? [];

  const typeBars =
    data?.incomeByType.map((tp) => ({
      label: t(`reports.finance.type.${tp.type}`),
      value: Number(tp.total),
      colorVar: 'var(--c2)',
    })) ?? [];

  return (
    <div>
      <PageHeader
        title={t('reports.finance.title')}
        description={t('reports.finance.description')}
        icon={PieChart}
        action={
          <div className="flex flex-wrap gap-2">
            <DateRangeFilter value={range} onChange={setRange} variant="solid" />
            <CsvExportButton
              filename={`xarajatlar-${String(data?.from ?? '').slice(0, 10) || 'davr'}`}
              title="Xarajatlar (kategoriya bo'yicha)"
              from={data?.from}
              to={data?.to}
              headers={['Kategoriya', 'Summa']}
              rows={
                data?.expensesByCategory.map((row) => ({
                  Kategoriya: catLabel(row.category),
                  Summa: row.total,
                })) ?? []
              }
            />
          </div>
        }
      />

      <DateRangeActiveBanner
        value={range}
        onClear={() => setRange({ period: '', dateFrom: '', dateTo: '' })}
        className="mb-4"
      />

      {isLoading || !data ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            <SectionHeading>{t('reports.sections.pnl')}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FinanceSummaryCard
                icon={TrendingUp}
                label={t('reports.kpi.revenue')}
                value={formatMoney(data.revenue)}
                tone="green"
                hint={t('reports.hints.revenue')}
              />
              <FinanceSummaryCard
                icon={TrendingDown}
                label={t('reports.kpi.expenses')}
                value={formatMoney(data.totalExpenses)}
                tone="red"
                hint={t('reports.hints.expenses')}
              />
              <FinanceSummaryCard
                icon={Wallet}
                label={t('reports.kpi.profit')}
                value={formatMoney(data.profit)}
                tone={profitPositive ? 'green' : 'red'}
                hint={t('reports.hints.profit')}
              />
              <FinanceSummaryCard
                icon={Percent}
                label={t('reports.finance.margin')}
                value={`${data.margin}%`}
                tone="violet"
                hint={t('reports.hints.margin')}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {t('reports.finance.pnlBasisNote')}
            </p>
          </div>

          {cashFlow && (
            <div className="space-y-3">
              <SectionHeading>
                {t('reports.finance.cashFlowTitle')}
              </SectionHeading>
              <p className="text-xs text-muted-foreground">
                {t('reports.finance.cashFlowNote')}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {cashFlow.accounts.map((acc) => (
                  <div
                    key={acc.account}
                    className="rounded-xl bg-sidebar-accent p-4 dark:bg-secondary"
                  >
                    <p className="text-xs font-medium text-muted-foreground">
                      {t(`finance.ledger.account.${acc.account}`)}
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {formatMoney(acc.closing)}
                    </p>
                    <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                      <div className="flex justify-between gap-2">
                        <span>{t('reports.finance.cashFlowOpening')}</span>
                        <span className="tabular-nums">
                          {formatMoney(acc.opening)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-emerald-600 dark:text-emerald-400">
                          + {t('reports.finance.cashFlowInflow')}
                        </span>
                        <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatMoney(acc.inflow)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-red-600 dark:text-red-400">
                          − {t('reports.finance.cashFlowOutflow')}
                        </span>
                        <span className="tabular-nums text-red-600 dark:text-red-400">
                          {formatMoney(acc.outflow)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title={t('reports.finance.revenueByService')}
              hint={t('reports.hints.revenueByService')}
            >
              {serviceBars.length ? (
                <HBarChart
                  items={serviceBars}
                  formatValue={(n) => formatMoney(n)}
                  maxRows={serviceBars.length}
                />
              ) : (
                <ChartEmpty label={t('reports.empty')} />
              )}
            </ChartCard>
            <ChartCard title={t('reports.finance.incomeByType')}>
              {typeBars.some((b) => b.value > 0) ? (
                <HBarChart items={typeBars} formatValue={(n) => formatMoney(n)} maxRows={5} />
              ) : (
                <ChartEmpty label={t('reports.empty')} />
              )}
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title={t('reports.finance.expensesByCategory')}>
              {expenseItems.length ? (
                <HBarChart
                  items={expenseItems}
                  formatValue={(n) => formatMoney(n)}
                  maxRows={11}
                />
              ) : (
                <ChartEmpty label={t('reports.empty')} />
              )}
            </ChartCard>
            <ChartCard title={t('reports.finance.incomeByMethod')}>
              {methodSlices.some((s) => s.value > 0) ? (
                <DonutChart
                  slices={methodSlices}
                  centerValue={formatMoney(data.revenue)}
                  centerLabel={t('reports.kpi.revenue')}
                  formatValue={(n) => formatMoney(n)}
                />
              ) : (
                <ChartEmpty label={t('reports.empty')} />
              )}
            </ChartCard>
          </div>

          <div className="space-y-3">
            <SectionHeading>{t('reports.sections.risk')}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-3">
              <FinanceSummaryCard
                icon={Coins}
                label={t('reports.kpi.debt')}
                value={formatMoney(data.debt)}
                tone="amber"
                hint={t('reports.hints.debt')}
              />
              <FinanceSummaryCard
                icon={XCircle}
                label={t('reports.finance.cancelLoss')}
                value={formatMoney(data.cancelLoss)}
                tone="red"
                hint={t('reports.hints.cancelLoss')}
              />
              <FinanceSummaryCard
                icon={Tag}
                label={t('reports.finance.discounts')}
                value={formatMoney(data.discounts)}
                tone="violet"
                hint={t('reports.hints.discounts')}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
