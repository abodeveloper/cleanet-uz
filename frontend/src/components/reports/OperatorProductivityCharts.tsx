import { useState } from 'react';
import {
  ChartCard,
  TrendChart,
  DonutChart,
  ChartEmpty,
  TableEmpty,
} from '@/components/charts';
import { SERIES } from '@/components/charts/palette';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { SectionHeading } from '@/pages/dashboard/_components';
import { OperatorDayOrdersDialog } from '@/components/reports/OperatorDayOrdersDialog';
import type { DateRangeParams, RoleScorecard } from '@/modules/reports';
import { cn, formatMoney, formatNumber } from '@/lib/utils';
import { useManagerAccess } from '@/lib/use-manager-access';

export type OperatorDailyTrendPoint = {
  day: string;
  count: number;
  revenue?: number;
  completedCount?: number;
  completedRevenue?: number;
  earned?: number;
};

interface OperatorProductivityChartsProps {
  dailyTrend: OperatorDailyTrendPoint[];
  scorecard: Extract<RoleScorecard, { kind: 'operator' }>;
  workerId?: string | 'me';
  range?: DateRangeParams;
  linkOrders?: boolean;
  /** Pul ko'rsatkichlari — xodimning o'z «Natijalarim → Statistika» sahifasida yo'q (pul «Hisobim» da). */
  withPay?: boolean;
}

export function OperatorProductivityCharts({
  dailyTrend,
  scorecard,
  workerId,
  range,
  linkOrders = true,
  withPay = true,
}: OperatorProductivityChartsProps) {
  const { t } = useTranslation();
  const { companyMoney } = useManagerAccess();
  const { formatDate } = useFormatDate();
  const { customerCallLogTypeOptions } = useLabels();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const canDrill = !!workerId && !!range;

  const activeDays = dailyTrend.filter(
    (d) =>
      d.count > 0 ||
      Number(d.revenue) > 0 ||
      Number(d.completedCount) > 0 ||
      Number(d.completedRevenue) > 0 ||
      Number(d.earned) > 0,
  );
  const ordersTrend = dailyTrend.map((d) => ({ label: d.day, value: d.count }));
  const revenueTrend = dailyTrend.map((d) => ({
    label: d.day,
    value: Number(d.revenue ?? 0),
  }));
  const earnedTrend = dailyTrend.map((d) => ({
    label: d.day,
    value: Number(d.earned ?? 0),
  }));

  const totalRevenue = dailyTrend.reduce(
    (s, d) => s + Number(d.revenue ?? 0),
    0,
  );
  const totalEarned = dailyTrend.reduce(
    (s, d) => s + Number(d.earned ?? 0),
    0,
  );
  const avgOrders =
    activeDays.length > 0
      ? activeDays.reduce((s, d) => s + d.count, 0) / activeDays.length
      : 0;
  const avgRevenue =
    activeDays.length > 0 ? totalRevenue / activeDays.length : 0;

  const callCountByType = new Map(
    scorecard.callOutcomes.map((r) => [r.type, r.count]),
  );
  const callSlices = customerCallLogTypeOptions.map((opt, i) => ({
    label: opt.label,
    value: callCountByType.get(opt.value) ?? 0,
    colorVar: SERIES[i % SERIES.length],
  }));
  const callTotal = scorecard.callsTotal;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t('myReports.operatorDailyOrdersTitle')}
          subtitle={t('myReports.operatorDailyOrdersSub', {
            avg: formatNumber(avgOrders),
          })}
        >
          {ordersTrend.some((p) => p.value > 0) ? (
            <TrendChart
              data={ordersTrend}
              colorVar="var(--c1)"
              formatValue={(n) => String(n)}
              formatLabel={(s) => s.slice(5)}
            />
          ) : (
            <ChartEmpty label={t('reports.empty')} />
          )}
        </ChartCard>

        {companyMoney ? (
          <ChartCard
            title={t('myReports.operatorDailyRevenueTitle')}
            subtitle={t('myReports.operatorDailyRevenueSub', {
              total: formatMoney(totalRevenue),
              avg: formatMoney(avgRevenue),
            })}
          >
            {revenueTrend.some((p) => p.value > 0) ? (
              <TrendChart
                data={revenueTrend}
                colorVar="var(--c3)"
                formatValue={(n) => formatMoney(n)}
                formatLabel={(s) => s.slice(5)}
              />
            ) : (
              <ChartEmpty label={t('reports.empty')} />
            )}
          </ChartCard>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {withPay ? (
          <ChartCard
            title={t('myReports.dailyEarnedTitle')}
            subtitle={t('myReports.dailyEarnedSub', {
              total: formatMoney(totalEarned),
            })}
          >
            {earnedTrend.some((p) => p.value > 0) ? (
              <TrendChart
                data={earnedTrend}
                colorVar="var(--c4)"
                formatValue={(n) => formatMoney(n)}
                formatLabel={(s) => s.slice(5)}
              />
            ) : (
              <ChartEmpty label={t('reports.empty')} />
            )}
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
              {t('myReports.completedOnlyPayHint')}
            </p>
          </ChartCard>
        ) : null}

        {/* O'z sahifasida bo'sh halqa turmasin: ish «Murojaatlar» da, jurnal faqat formadan yoziladi. */}
        {withPay || callTotal > 0 ? (
        <ChartCard
          title={t('myReports.operatorCallOutcomesTitle')}
          subtitle={t('myReports.operatorCallOutcomesSub', {
            total: callTotal,
          })}
        >
          {callTotal > 0 ? (
            <DonutChart
              slices={callSlices}
              centerValue={String(callTotal)}
              centerLabel={t('common.fields.total')}
            />
          ) : (
            <ChartEmpty label={t('myReports.operatorNoCalls')} />
          )}
        </ChartCard>
        ) : null}
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('myReports.operatorDailyTableTitle')}</SectionHeading>
        <Card>
          <CardContent className="p-0">
            {activeDays.length === 0 ? (
              <TableEmpty label={t('reports.empty')} />
            ) : (
              <div className="max-h-80 overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('reports.workforce.dateWorkDay')}</TableHead>
                      <TableHead className="text-right">
                        {t('reports.orders.created')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('myReports.operatorColCompleted')}
                      </TableHead>
                      {companyMoney ? (
                        <TableHead className="text-right">
                          {t('myReports.operatorColCompletedRevenue')}
                        </TableHead>
                      ) : null}
                      <TableHead className="text-right">
                        {t('myReports.earned')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...activeDays].reverse().map((d) => {
                      const canOpen =
                        canDrill &&
                        (d.count > 0 ||
                          Number(d.completedCount ?? 0) > 0 ||
                          Number(d.earned ?? 0) > 0);
                      return (
                      <TableRow
                        key={d.day}
                        className={cn(
                          canOpen &&
                            'cursor-pointer transition-colors hover:bg-muted/40',
                        )}
                        onClick={
                          canOpen ? () => setSelectedDay(d.day) : undefined
                        }
                        title={
                          canOpen
                            ? t('myReports.operatorDayOrdersHint')
                            : undefined
                        }
                      >
                        <TableCell className="whitespace-nowrap">
                          {formatDate(d.day)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {d.count}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {Number(d.completedCount ?? 0) > 0
                            ? d.completedCount
                            : '—'}
                        </TableCell>
                        {companyMoney ? (
                          <TableCell className="text-right tabular-nums">
                            {Number(d.completedRevenue ?? 0) > 0
                              ? formatMoney(d.completedRevenue ?? 0)
                              : '—'}
                          </TableCell>
                        ) : null}
                        <TableCell className="text-right tabular-nums">
                          {Number(d.earned ?? 0) > 0
                            ? formatMoney(d.earned ?? 0)
                            : '—'}
                        </TableCell>
                      </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
        {canDrill &&
        activeDays.some(
          (d) =>
            d.count > 0 ||
            Number(d.completedCount ?? 0) > 0 ||
            Number(d.earned ?? 0) > 0,
        ) ? (
          <p className="text-xs text-muted-foreground">
            {t('myReports.operatorDayOrdersHint')}
          </p>
        ) : null}
      </div>

      <OperatorDayOrdersDialog
        open={!!selectedDay}
        onOpenChange={(open) => {
          if (!open) setSelectedDay(null);
        }}
        workerId={workerId}
        range={range ?? {}}
        day={selectedDay}
        linkOrders={linkOrders}
      />
    </div>
  );
}
