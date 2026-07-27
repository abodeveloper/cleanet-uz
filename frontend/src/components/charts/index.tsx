import { useId, useCallback, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp, TrendingDown } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn, formatCompactNumber } from "@/lib/utils";
import { MetricHint } from "@/pages/dashboard/_components/MetricHint";
import { useTranslation } from "@/i18n";

/**
 * Tasdiqlangan kategorik palitra (dataviz skill). Slotlar qat'iy tartibda.
 * Tema (light/dark) Tailwind `dark:` orqali CSS o'zgaruvchilarida almashadi.
 */
export const CHART_PALETTE = cn(
  "[--c1:#2a78d6] [--c2:#1baf7a] [--c3:#eda100] [--c4:#008300]",
  "[--c5:#4a3aa7] [--c6:#e34948] [--c7:#e87ba4] [--c8:#eb6834]",
  "[--chart-grid:#eae8e4] [--chart-axis:#8a8782] [--chart-ink:#1c1917]",
  "dark:[--c1:#3987e5] dark:[--c2:#199e70] dark:[--c3:#c98500] dark:[--c4:#22a922]",
  "dark:[--c5:#9085e9] dark:[--c6:#e66767] dark:[--c7:#d55181] dark:[--c8:#d95926]",
  "dark:[--chart-grid:#2a2724] dark:[--chart-axis:#7d7a74] dark:[--chart-ink:#fafaf9]",
);

export const SERIES = [
  "var(--c1)",
  "var(--c2)",
  "var(--c3)",
  "var(--c4)",
  "var(--c5)",
  "var(--c6)",
  "var(--c7)",
  "var(--c8)",
];

/** SVG stroke/fill uchun (CSS var Recharts Line'da ishonchsiz). */
export const SERIES_HEX = [
  "#2a78d6",
  "#1baf7a",
  "#eda100",
  "#008300",
  "#4a3aa7",
  "#e34948",
  "#e87ba4",
  "#eb6834",
];

// ─── O'sish "pill" (FinanceSummaryCard footer'i uchun) ────────

export function GrowthPill({
  value,
  suffix,
  invert = false,
}: {
  value?: number | null;
  suffix?: string;
  /** Metrikaning o'sishi yomon bo'lsa (masalan qayta yuvish %) — ranglar teskari. */
  invert?: boolean;
}) {
  // Oldingi davr bilan taqqoslash bo'lmasa (null) — pill ko'rsatilmaydi.
  if (value == null) {
    return suffix ? (
      <span className="text-xs text-muted-foreground">{suffix}</span>
    ) : null;
  }
  const up = value >= 0;
  const good = invert ? !up : up;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold",
          good
            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            : "bg-red-500/12 text-red-600 dark:text-red-400",
        )}
      >
        <Icon className="size-3" />
        {`${up ? "+" : ""}${value.toFixed(1)}%`}
      </span>
      {suffix && <span className="text-muted-foreground">{suffix}</span>}
    </span>
  );
}

// ─── Grafik kartochkasi (ilova Card'i ustida) ─────────────────

export function ChartCard({
  title,
  subtitle,
  hint,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  /** Title yonida ⓘ — grafik qanday hisoblanishi. */
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn(CHART_PALETTE, className)}>
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0 pb-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <CardTitle className="text-sm font-semibold">{title}</CardTitle>
            {hint ? <MetricHint text={hint} /> : null}
          </div>
          {subtitle && (
            <CardDescription className="text-xs">{subtitle}</CardDescription>
          )}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function ChartEmpty({ label }: { label: string }) {
  return (
    <div className="flex h-44 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border/60 bg-muted/20 px-4 text-center">
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

// ─── Themed tooltip ───────────────────────────────────────────

interface TooltipProps {
  active?: boolean;
  payload?: {
    value: number;
    name?: string;
    color?: string;
    dataKey?: string | number;
    payload: { label?: string; day?: string };
  }[];
  label?: string | number;
  valueFormatter?: (n: number) => string;
  labelFormatter?: (s: string) => string;
}

function ChartTooltip({
  active,
  payload,
  label,
  valueFormatter = (n) => String(n),
  labelFormatter = (s) => s,
}: TooltipProps) {
  if (!active || !payload?.length) return null;
  const lbl = payload[0]?.payload?.label ?? payload[0]?.payload?.day ?? label;
  const multi = payload.length > 1;
  return (
    <div className="rounded-lg border border-border/70 bg-popover px-3 py-2 shadow-lg">
      <div className="text-[11px] text-muted-foreground">
        {labelFormatter(String(lbl ?? ""))}
      </div>
      {multi ? (
        <ul className="mt-1.5 space-y-1">
          {payload.map((p) => (
            <li
              key={String(p.dataKey ?? p.name)}
              className="flex items-center justify-between gap-4 text-sm"
            >
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: p.color }}
                />
                {p.name}
              </span>
              <span className="font-semibold tabular-nums">
                {valueFormatter(Number(p.value))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-0.5 flex items-center justify-between gap-4 text-sm">
          {payload[0].name &&
          payload[0].name !== "value" &&
          payload[0].name !== payload[0].dataKey ? (
            <span className="text-muted-foreground">{payload[0].name}</span>
          ) : null}
          <span className="font-semibold tabular-nums">
            {valueFormatter(Number(payload[0].value))}
          </span>
        </div>
      )}
    </div>
  );
}

// ─── Trend (gradientli area, silliq egri) ─────────────────────

export interface TrendPoint {
  label: string;
  value: number;
}

export function TrendChart({
  data,
  height = 220,
  colorVar = "var(--c1)",
  formatValue = (n) => String(n),
  formatLabel = (s) => s,
}: {
  data: TrendPoint[];
  height?: number;
  colorVar?: string;
  formatValue?: (n: number) => string;
  formatLabel?: (s: string) => string;
}) {
  const gid = useId().replace(/:/g, "");
  const { locale } = useTranslation();
  const tickFormatter = useCallback(
    (n: number) => formatCompactNumber(n, locale),
    [locale],
  );
  if (!data.length) return null;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart
        data={data}
        margin={{ top: 16, right: 12, left: 4, bottom: 0 }}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colorVar} stopOpacity={0.3} />
            <stop offset="100%" stopColor={colorVar} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="label"
          tickFormatter={formatLabel}
          tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
          axisLine={false}
          tickLine={false}
          minTickGap={28}
          dy={6}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
          axisLine={false}
          tickLine={false}
          width={locale === "en" ? 40 : 58}
          tickFormatter={tickFormatter}
        />
        <Tooltip
          cursor={{ stroke: "var(--chart-grid)", strokeWidth: 1 }}
          content={
            <ChartTooltip
              valueFormatter={formatValue}
              labelFormatter={formatLabel}
            />
          }
        />
        <Area
          type="monotone"
          dataKey="value"
          name=""
          stroke={colorVar}
          strokeWidth={2.5}
          fill={`url(#${gid})`}
          dot={false}
          activeDot={{
            r: 4,
            strokeWidth: 2,
            stroke: "var(--color-card, #fff)",
          }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── Ko‘p chiziqli trend (m² xizmatlar) ───────────────────────

export interface MultiLineSeries {
  key: string;
  name: string;
}

export function MultiLineChart({
  points,
  series,
  height = 240,
  colorOffset = 0,
  formatValue = (n) => String(n),
  formatLabel = (s) => s,
}: {
  /** Har nuqta: { label|day, [seriesKey]: number } */
  points: Record<string, string | number>[];
  series: MultiLineSeries[];
  height?: number;
  /** Palitra siljishi — turli chartlar bir xil ko‘rinmasin. */
  colorOffset?: number;
  formatValue?: (n: number) => string;
  formatLabel?: (s: string) => string;
}) {
  const { locale } = useTranslation();
  const tickFormatter = useCallback(
    (n: number) => formatCompactNumber(n, locale),
    [locale],
  );
  if (!points.length || !series.length) return null;

  const data = points.map((p) => ({
    ...p,
    label: String(p.label ?? p.day ?? ""),
  }));
  const xKey = data[0] && "label" in data[0] ? "label" : "day";

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart
        data={data}
        margin={{ top: 12, right: 12, left: 4, bottom: 0 }}
      >
        <CartesianGrid
          stroke="var(--chart-grid)"
          strokeDasharray="3 3"
          vertical={false}
        />
        <XAxis
          dataKey={xKey}
          tickFormatter={formatLabel}
          tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
          axisLine={false}
          tickLine={false}
          minTickGap={28}
          dy={6}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
          axisLine={false}
          tickLine={false}
          width={locale === "en" ? 40 : 58}
          tickFormatter={tickFormatter}
        />
        <Tooltip
          cursor={{ stroke: "var(--chart-grid)", strokeWidth: 1 }}
          content={
            <ChartTooltip
              valueFormatter={formatValue}
              labelFormatter={formatLabel}
            />
          }
        />
        <Legend
          wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
          iconType="circle"
          iconSize={8}
        />
        {series.map((s, i) => {
          const color =
            SERIES_HEX[(i + colorOffset) % SERIES_HEX.length];
          return (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={color}
              strokeWidth={2.25}
              dot={false}
              connectNulls
              isAnimationActive={false}
              legendType="plainline"
              activeDot={{
                r: 3.5,
                strokeWidth: 2,
                fill: color,
                stroke: "var(--color-card, #fff)",
              }}
            />
          );
        })}
      </LineChart>
    </ResponsiveContainer>
  );
}

// ─── Reyting ustunlari (gorizontal, dumaloq, yorliqli) ─────────

export interface BarItem {
  label: string;
  value: number;
  colorVar?: string;
}

function truncateTick(max = 16) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return function Tick(props: any) {
    const x = Number(props?.x ?? 0);
    const y = Number(props?.y ?? 0);
    const text: string = String(props?.payload?.value ?? "");
    const short = text.length > max ? `${text.slice(0, max - 1)}…` : text;
    return (
      <text
        x={x}
        y={y}
        dy={4}
        textAnchor="end"
        fill="var(--chart-axis)"
        fontSize={12}
      >
        {short}
      </text>
    );
  };
}

export function HBarChart({
  items,
  formatValue = (n) => String(n),
  maxRows = 8,
}: {
  items: BarItem[];
  formatValue?: (n: number) => string;
  maxRows?: number;
}) {
  const rows = items.slice(0, maxRows);
  if (!rows.length) return null;
  const height = Math.max(rows.length * 40, 80);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={rows}
        layout="vertical"
        margin={{ top: 0, right: 56, left: 8, bottom: 0 }}
        barCategoryGap={10}
      >
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="label"
          width={120}
          tickLine={false}
          axisLine={false}
          tick={truncateTick(18)}
        />
        <Tooltip
          cursor={{ fill: "var(--chart-grid)", opacity: 0.4 }}
          content={<ChartTooltip valueFormatter={formatValue} />}
        />
        <Bar
          dataKey="value"
          radius={[6, 6, 6, 6]}
          barSize={18}
          minPointSize={3}
        >
          {rows.map((r, i) => (
            <Cell key={i} fill={r.colorVar ?? SERIES[i % SERIES.length]} />
          ))}
          <LabelList
            dataKey="value"
            position="right"
            formatter={(v: unknown) => formatValue(Number(v))}
            fill="var(--chart-ink)"
            fontSize={11}
            fontWeight={600}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Donut (markaziy yorliq + legenda) ────────────────────────

export interface DonutSlice {
  label: string;
  value: number;
  colorVar?: string;
}

export function DonutChart({
  slices,
  centerLabel,
  centerValue,
  formatValue = (n) => String(n),
  size = 168,
  compact = false,
}: {
  slices: DonutSlice[];
  centerLabel?: string;
  centerValue?: string;
  formatValue?: (n: number) => string;
  /** Faqat maxsus joylar uchun (masalan: orders WIP). */
  size?: number;
  compact?: boolean;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const data = slices.filter((s) => s.value > 0);
  const outer = size === 168 ? 78 : Math.round(size * 0.46);
  const inner = size === 168 ? 54 : Math.round(size * 0.32);
  const large = size > 168;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div
        className={cn("relative shrink-0", large && "isolate")}
        style={{ width: size, height: size }}
      >
        {large && (centerValue || centerLabel) ? (
          <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center text-center">
            {centerValue && (
              <span className="max-w-[8rem] truncate text-lg font-semibold tabular-nums">
                {centerValue}
              </span>
            )}
            {centerLabel && (
              <span className="mt-0.5 max-w-[8rem] truncate text-[11px] leading-tight text-muted-foreground">
                {centerLabel}
              </span>
            )}
          </div>
        ) : null}
        <div className={cn(large && "relative z-10 size-full")}>
          <ResponsiveContainer width={size} height={size}>
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={inner}
                outerRadius={outer}
                paddingAngle={data.length > 1 ? 2 : 0}
                strokeWidth={0}
              >
                {data.map((s, i) => (
                  <Cell
                    key={i}
                    fill={s.colorVar ?? SERIES[i % SERIES.length]}
                  />
                ))}
              </Pie>
              <Tooltip
                wrapperStyle={
                  large ? { zIndex: 40, outline: "none" } : undefined
                }
                content={
                  <ChartTooltip
                    valueFormatter={formatValue}
                  />
                }
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        {!large && (centerValue || centerLabel) ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            {centerValue && (
              <span className="max-w-[6.5rem] truncate text-sm font-semibold tabular-nums">
                {centerValue}
              </span>
            )}
            {centerLabel && (
              <span className="mt-0.5 max-w-[6.5rem] truncate text-[10px] text-muted-foreground">
                {centerLabel}
              </span>
            )}
          </div>
        ) : null}
      </div>
      <div
        className={cn(
          "min-w-0 flex-1",
          compact ? "space-y-0.5" : "space-y-2",
        )}
      >
        {slices.map((s, i) => {
          const pct = total > 0 ? (s.value / total) * 100 : 0;
          return (
            <div
              key={i}
              className={cn(
                "flex items-center",
                compact
                  ? "min-w-0 gap-1.5 text-[11px] leading-snug"
                  : "gap-2.5 text-sm",
              )}
            >
              <span
                className={cn(
                  "shrink-0 rounded-full",
                  compact ? "size-2" : "size-2.5",
                )}
                style={{
                  backgroundColor: s.colorVar ?? SERIES[i % SERIES.length],
                }}
              />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {s.label}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {pct.toFixed(0)}%
              </span>
              <span
                className={cn(
                  "text-right font-semibold tabular-nums",
                  compact ? "w-10 shrink-0" : "w-24",
                )}
              >
                {formatValue(s.value)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
