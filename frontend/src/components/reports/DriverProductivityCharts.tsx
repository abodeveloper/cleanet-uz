import { useState } from 'react';
import {
  ChartCard,
  TrendChart,
  ChartEmpty,
  TableEmpty,
} from '@/components/charts';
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
import { SectionHeading } from '@/pages/dashboard/_components';
import { DriverDayTripsDialog } from '@/components/reports/DriverDayTripsDialog';
import type { DateRangeParams, RoleScorecard } from '@/modules/reports';
import { cn, formatMoney, formatNumber } from '@/lib/utils';

export type DriverDailyTrendPoint = {
  day: string;
  count: number;
  pickups?: number;
  deliveries?: number;
  earned?: number;
};

interface DriverProductivityChartsProps {
  dailyTrend: DriverDailyTrendPoint[];
  scorecard: Extract<RoleScorecard, { kind: 'driver' }>;
  workerId?: string | 'me';
  range?: DateRangeParams;
  linkOrders?: boolean;
  /** Pul ko'rsatkichlari — xodimning o'z «Natijalarim → Statistika» sahifasida yo'q (pul «Hisobim» da). */
  withPay?: boolean;
}

export function DriverProductivityCharts({
  dailyTrend,
  scorecard,
  workerId,
  range,
  linkOrders = true,
  withPay = true,
}: DriverProductivityChartsProps) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const canDrill = !!workerId && !!range;

  const activeDays = dailyTrend.filter(
    (d) =>
      d.count > 0 ||
      Number(d.pickups) > 0 ||
      Number(d.deliveries) > 0 ||
      Number(d.earned) > 0,
  );
  const tripsTrend = dailyTrend.map((d) => ({ label: d.day, value: d.count }));
  const pickupTrend = dailyTrend.map((d) => ({
    label: d.day,
    value: Number(d.pickups ?? 0),
  }));
  const deliveryTrend = dailyTrend.map((d) => ({
    label: d.day,
    value: Number(d.deliveries ?? 0),
  }));
  const earnedTrend = dailyTrend.map((d) => ({
    label: d.day,
    value: Number(d.earned ?? 0),
  }));

  const totalEarned = dailyTrend.reduce(
    (s, d) => s + Number(d.earned ?? 0),
    0,
  );
  const avgTrips =
    activeDays.length > 0
      ? activeDays.reduce((s, d) => s + d.count, 0) / activeDays.length
      : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t('myReports.driverDailyTripsTitle')}
          subtitle={t('myReports.driverDailyTripsSub', {
            avg: formatNumber(avgTrips),
          })}
        >
          {tripsTrend.some((p) => p.value > 0) ? (
            <TrendChart
              data={tripsTrend}
              colorVar="var(--c1)"
              formatValue={(n) => String(n)}
              formatLabel={(s) => s.slice(5)}
            />
          ) : (
            <ChartEmpty label={t('reports.empty')} />
          )}
        </ChartCard>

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
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t('dashboard.myStats.pickups')}
          subtitle={t('myReports.driverPickupsSub', {
            count: scorecard.pickups,
          })}
        >
          {pickupTrend.some((p) => p.value > 0) ? (
            <TrendChart
              data={pickupTrend}
              colorVar="var(--c2)"
              formatValue={(n) => String(n)}
              formatLabel={(s) => s.slice(5)}
            />
          ) : (
            <ChartEmpty label={t('reports.empty')} />
          )}
        </ChartCard>

        <ChartCard
          title={t('dashboard.myStats.deliveries')}
          subtitle={t('myReports.driverDeliveriesSub', {
            count: scorecard.deliveries,
          })}
        >
          {deliveryTrend.some((p) => p.value > 0) ? (
            <TrendChart
              data={deliveryTrend}
              colorVar="var(--c3)"
              formatValue={(n) => String(n)}
              formatLabel={(s) => s.slice(5)}
            />
          ) : (
            <ChartEmpty label={t('reports.empty')} />
          )}
        </ChartCard>
      </div>

      <div className="space-y-3">
        <SectionHeading>{t('myReports.driverDailyTableTitle')}</SectionHeading>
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
                        {t('dashboard.myStats.pickups')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('dashboard.myStats.deliveries')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('reports.workforce.compareTrips')}
                      </TableHead>
                      {withPay ? (
                        <TableHead className="text-right">
                          {t('myReports.earned')}
                        </TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...activeDays].reverse().map((d) => (
                      <TableRow
                        key={d.day}
                        className={cn(
                          canDrill &&
                            d.count > 0 &&
                            'cursor-pointer transition-colors hover:bg-muted/40',
                        )}
                        onClick={
                          canDrill && d.count > 0
                            ? () => setSelectedDay(d.day)
                            : undefined
                        }
                        title={
                          canDrill && d.count > 0
                            ? t('reports.workforce.rowHint')
                            : undefined
                        }
                      >
                        <TableCell className="whitespace-nowrap">
                          {formatDate(d.day)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {Number(d.pickups ?? 0)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {Number(d.deliveries ?? 0)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {d.count}
                        </TableCell>
                        {withPay ? (
                          <TableCell className="text-right tabular-nums">
                            {Number(d.earned ?? 0) > 0
                              ? formatMoney(d.earned ?? 0)
                              : '—'}
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
        {canDrill && activeDays.some((d) => d.count > 0) ? (
          <p className="text-xs text-muted-foreground">
            {t('reports.workforce.rowHint')}
          </p>
        ) : null}
      </div>

      <DriverDayTripsDialog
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
