import { useState } from 'react';
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { ChartCard } from '@/components/charts';
import { CHART_PALETTE } from '@/components/charts/palette';
import {
  LoadingState,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import {
  formatCompactNumber,
  formatMoney,
  formatNumber,
} from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  canCompare,
  TREND_FORECAST_DAYS,
  trendPoints,
  type ForecastRange,
  type InsightsForecast,
  type InsightsKpi,
  type TrendMetric,
  type TrendPoint,
} from '@/modules/insights';

const ACTUAL = '#2a78d6';
const PREVIOUS = '#a8a29e';

/** Kun yorlig'i o'qda: «25.10» — tilga bog'liq emas, qisqa. */
const axisDay = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;

/**
 * Kunlik dinamika: shu davr (to'q chiziq), o'tgan teng davr (punktir) va
 * keyingi 7 kun prognozi oralig'i bilan (soya). Prognoz alohida karta
 * emas — chiziqning davomi, raqami grafik ostida.
 */
export function InsightsTrendCard({
  kpi,
  forecast,
  today,
  showMoney,
}: {
  kpi: InsightsKpi | undefined;
  forecast: InsightsForecast | undefined;
  today: string;
  showMoney: boolean;
}) {
  const { t } = useTranslation();
  const [metric, setMetric] = useState<TrendMetric>('ordersCreated');
  const active: TrendMetric = showMoney ? metric : 'ordersCreated';
  const money = active === 'revenue';
  const fc = forecast?.metrics.find((m) => m.metric === active);
  const fmt = (n: number) =>
    money
      ? formatMoney(n)
      : t('insights.forecast.orders', { count: formatNumber(n) });

  // Bo'sh yoki chala oldingi davr nol chizig'i bo'lib ko'rinmasin.
  const compared = !kpi || canCompare(kpi);
  const points = kpi
    ? trendPoints(kpi.days, compared ? kpi.previous.days : [], active, today, fc)
    : [];

  return (
    <ChartCard
      title={t('insights.trend.title')}
      subtitle={t(compared ? 'insights.trend.subtitle' : 'insights.trend.subtitleAlone')}
    >
      {!kpi ? (
        <LoadingState kind="data" />
      ) : (
        <div className="space-y-4">
          {showMoney && (
            <div className="w-full sm:w-fit">
              <Tabs
                value={metric}
                onValueChange={(v) => setMetric(v as TrendMetric)}
              >
                <div className={segmentTabsShell}>
                  <TabsList className={segmentTabsList}>
                    <TabsTrigger
                      value="ordersCreated"
                      className={segmentTabsTrigger}
                    >
                      {t('insights.forecast.metric.ordersCreated')}
                    </TabsTrigger>
                    <TabsTrigger value="revenue" className={segmentTabsTrigger}>
                      {t('insights.forecast.metric.revenue')}
                    </TabsTrigger>
                  </TabsList>
                </div>
              </Tabs>
            </div>
          )}
          <TrendChart points={points} money={money} fmt={fmt} />
          <Legend hasForecast={!!fc} hasPrevious={compared} />
          {forecast && (
            <ForecastStrip
              range7={fc?.week}
              range30={fc?.month}
              last7={fc?.lastWeek}
              last30={fc?.lastMonth}
              money={money}
              notEnough={
                fc
                  ? null
                  : t('insights.forecast.notEnough', {
                      days: forecast.historyDays,
                      weeks: Math.ceil(forecast.minDays / 7),
                    })
              }
            />
          )}
        </div>
      )}
    </ChartCard>
  );
}

function TrendChart({
  points,
  money,
  fmt,
}: {
  points: TrendPoint[];
  money: boolean;
  fmt: (n: number) => string;
}) {
  const { t, locale } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  if (points.length < 2) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {t('insights.trend.empty')}
      </p>
    );
  }
  return (
    <div className={cn(CHART_PALETTE, 'h-60 w-full sm:h-72')}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={points}
          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            stroke="var(--chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="day"
            tickFormatter={axisDay}
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
            dy={6}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            axisLine={false}
            tickLine={false}
            width={money ? 52 : 32}
            allowDecimals={false}
            tickFormatter={(n: number) => formatCompactNumber(n, locale)}
          />
          <Tooltip
            cursor={{ stroke: 'var(--chart-grid)', strokeWidth: 1 }}
            wrapperStyle={{
              zIndex: 50,
              outline: 'none',
              pointerEvents: 'none',
            }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as TrendPoint | undefined;
              if (!active || !p) return null;
              const isForecast = p.actual == null && p.forecast != null;
              return (
                <div className="rounded-lg border bg-card px-3 py-2 text-card-foreground shadow-lg">
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateAbsolute(`${p.day}T12:00:00`)}
                  </p>
                  {isForecast ? (
                    <>
                      <TipRow
                        color={ACTUAL}
                        dashed
                        label={t('insights.trend.forecast')}
                        value={fmt(p.forecast!)}
                      />
                      {p.band && (
                        <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                          {t('insights.trend.bandTip', {
                            low: formatNumber(p.band[0]),
                            high: formatNumber(p.band[1]),
                          })}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      {p.actual != null && (
                        <TipRow
                          color={ACTUAL}
                          label={t('insights.trend.current')}
                          value={fmt(p.actual)}
                        />
                      )}
                      {p.previous != null && (
                        <TipRow
                          color={PREVIOUS}
                          dashed
                          label={t('insights.trend.previous')}
                          value={fmt(p.previous)}
                        />
                      )}
                    </>
                  )}
                </div>
              );
            }}
          />
          <Area
            dataKey="band"
            stroke="none"
            fill={ACTUAL}
            fillOpacity={0.12}
            isAnimationActive={false}
            connectNulls={false}
          />
          <Line
            dataKey="previous"
            stroke={PREVIOUS}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="forecast"
            stroke={ACTUAL}
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="actual"
            stroke={ACTUAL}
            strokeWidth={2.5}
            dot={false}
            activeDot={{
              r: 4,
              strokeWidth: 2,
              stroke: 'var(--color-card, #fff)',
            }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function TipRow({
  color,
  dashed,
  label,
  value,
}: {
  color: string;
  dashed?: boolean;
  label: string;
  value: string;
}) {
  return (
    <div className="mt-1 flex items-center justify-between gap-4 text-sm">
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <span
          className="h-0 w-3 border-t-2"
          style={{
            borderColor: color,
            borderTopStyle: dashed ? 'dashed' : 'solid',
          }}
        />
        {label}
      </span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function Legend({ hasForecast, hasPrevious }: { hasForecast: boolean; hasPrevious: boolean }) {
  const { t } = useTranslation();
  const item = (swatch: React.ReactNode, label: string) => (
    <span className="inline-flex items-center gap-1.5">
      {swatch}
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {item(
        <span
          className="h-0 w-4 border-t-[2.5px]"
          style={{ borderColor: ACTUAL }}
        />,
        t('insights.trend.current'),
      )}
      {hasPrevious && item(
        <span
          className="h-0 w-4 border-t-2 border-dashed"
          style={{ borderColor: PREVIOUS }}
        />,
        t('insights.trend.previous'),
      )}
      {hasForecast &&
        item(
          <span
            className="h-2.5 w-4 rounded-sm"
            style={{ background: `${ACTUAL}26` }}
          />,
          t('insights.trend.forecastLegend', { days: TREND_FORECAST_DAYS }),
        )}
    </div>
  );
}

/** Prognoz raqami — taxmin va oraliq, yonida o'tgan shuncha kunning haqiqati. */
function ForecastStrip({
  range7,
  range30,
  last7,
  last30,
  money,
  notEnough,
}: {
  range7?: ForecastRange;
  range30?: ForecastRange;
  last7?: number;
  last30?: number;
  money: boolean;
  notEnough: string | null;
}) {
  const { t, locale } = useTranslation();
  if (notEnough) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground">
        <TrendingUp className="size-4 shrink-0" />
        {notEnough}
      </p>
    );
  }
  if (!range7 || !range30) return null;
  const value = (n: number) =>
    money
      ? formatMoney(n)
      : t('insights.forecast.orders', { count: formatNumber(n) });
  const range = (r: ForecastRange) =>
    money
      ? `${formatCompactNumber(r.low, locale)} – ${formatCompactNumber(r.high, locale)}`
      : `${formatNumber(r.low)}–${formatNumber(r.high)}`;
  const cell = (label: string, r: ForecastRange, last: number) => (
    <div className="rounded-lg bg-muted/40 px-3 py-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">
        {t('insights.forecast.about', { value: value(r.value) })}
      </p>
      <p className="text-xs tabular-nums text-muted-foreground">
        {t('insights.trend.rangeLine', {
          range: range(r),
          actual: value(last),
        })}
      </p>
    </div>
  );
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {cell(t('insights.forecast.next7'), range7, last7 ?? 0)}
      {cell(t('insights.forecast.next30'), range30, last30 ?? 0)}
    </div>
  );
}
