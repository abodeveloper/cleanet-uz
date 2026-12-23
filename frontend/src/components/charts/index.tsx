import {
  useId,
  useCallback,
  useEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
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
import { Inbox, Minus, Table2, TrendingUp, TrendingDown, type LucideIcon } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn, formatCompactNumber } from "@/lib/utils";
import { CHART_PALETTE, SERIES, SERIES_HEX } from "./palette";
import { MetricHint } from "@/pages/dashboard/_components/MetricHint";
import { useTranslation } from "@/i18n";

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
  // O'zgarmagan ko'rsatkich — yaxshi ham, yomon ham emas: «Qayta yuvish +0.0%»
  // qizil va yuqoriga o'q bilan chiqardi (2026-12-23).
  const same = Math.abs(value) < 0.05;
  const up = value > 0;
  const good = invert ? !up : up;
  const Icon = same ? Minus : up ? TrendingUp : TrendingDown;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold",
          same
            ? "bg-muted text-muted-foreground"
            : good
            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            : "bg-red-500/12 text-red-600 dark:text-red-400",
        )}
      >
        <Icon className="size-3" />
        {same ? "0%" : `${up ? "+" : ""}${value.toFixed(1)}%`}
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
    <Card
      className={cn(
        CHART_PALETTE,
        "flex h-full min-w-0 flex-col overflow-hidden",
        className,
      )}
    >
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
      <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {children}
      </CardContent>
    </Card>
  );
}

export function ChartEmpty({
  label,
  description,
  icon: Icon = Inbox,
}: {
  label: string;
  description?: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex min-h-44 w-full flex-1 flex-col items-center justify-center gap-3 rounded-xl bg-muted/40 px-4 py-8 text-center">
      <div className="relative">
        <div className="absolute inset-0 -z-10 rounded-full bg-muted-foreground/10 blur-xl" />
        <div className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-muted to-background text-muted-foreground shadow-sm ring-1 ring-border/70">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden />
        </div>
      </div>
      <div className="space-y-0.5">
        <p className="text-sm font-medium text-foreground/80">{label}</p>
        {description ? (
          <p className="max-w-[16rem] text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Jadval / ro‘yxat bo‘sh — ChartEmpty bilan bir xil uslub, card ichida. */
export function TableEmpty({
  label,
  description,
  icon: Icon = Table2,
  className,
}: {
  label: string;
  description?: string;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <div className={cn("px-4 py-5 sm:px-6", className)}>
      <ChartEmpty label={label} description={description} icon={Icon} />
    </div>
  );
}

/** Kategoriya + son — tartiblangan ro‘yxat (bar o‘rniga). */
export function RankedList({
  items,
  formatValue = (n) => String(n),
  maxRows = 8,
  includeZero = false,
}: {
  items: { label: string; value: number; colorVar?: string }[];
  formatValue?: (n: number) => string;
  maxRows?: number;
  /** 0 qiymatli qatorlarni ham ko‘rsatish. */
  includeZero?: boolean;
}) {
  const rows = [...items]
    .filter((r) => (includeZero ? r.value >= 0 : r.value > 0))
    .sort((a, b) => b.value - a.value)
    .slice(0, maxRows);
  if (!rows.length) return null;
  const total = rows.reduce((s, r) => s + Math.max(r.value, 0), 0);
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ol className="space-y-3">
      {rows.map((r, i) => {
        const pct = total > 0 ? (r.value / total) * 100 : 0;
        const widthPct =
          r.value > 0 ? Math.max((r.value / max) * 100, 4) : 0;
        const color = r.colorVar ?? SERIES[i % SERIES.length];
        return (
          <li key={`${r.label}-${i}`} className="space-y-1.5">
            <div className="flex items-baseline gap-2 text-sm">
              <span
                className="mt-0.5 size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span className="w-5 shrink-0 tabular-nums text-muted-foreground">
                {i + 1}.
              </span>
              <span
                className="min-w-0 flex-1 break-words font-medium"
                title={r.label}
              >
                {r.label}
              </span>
              {/* Telefonda foiz chiziq yonida — nomga joy qolsin. */}
              <span className="hidden shrink-0 tabular-nums text-muted-foreground sm:inline">
                {pct.toFixed(0)}%
              </span>
              <span className="shrink-0 text-right font-semibold tabular-nums">
                {formatValue(r.value)}
              </span>
            </div>
            <div className="ml-[1.875rem] flex items-center gap-2">
              <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted/60">
                <div
                  className="h-full rounded-full transition-[width]"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
              <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground sm:hidden">
                {pct.toFixed(0)}%
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ─── Themed tooltip ───────────────────────────────────────────

const CHART_TOOLTIP_WRAPPER_STYLE: CSSProperties = {
  zIndex: 50,
  outline: "none",
  pointerEvents: "none",
};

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
  const title = labelFormatter(String(lbl ?? ""));
  const multi = payload.length > 1;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-card-foreground shadow-lg">
      {title ? (
        <div className="text-[11px] text-muted-foreground">{title}</div>
      ) : null}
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
          payload[0].name !== payload[0].dataKey &&
          payload[0].name !== String(lbl ?? "") ? (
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
          wrapperStyle={CHART_TOOLTIP_WRAPPER_STYLE}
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
          wrapperStyle={CHART_TOOLTIP_WRAPPER_STYLE}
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
          const color = SERIES_HEX[(i + colorOffset) % SERIES_HEX.length];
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

/** Uzun nom ikki qatorga bo'linadi — «Adyol yuvish (1 k…» qaysi biri ekanini aytmaydi. */
function tickLines(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const cut = text.lastIndexOf(" ", max);
  const at = cut > 0 ? cut : max;
  const rest = text.slice(at).trim();
  return [
    text.slice(0, at),
    rest.length > max ? `${rest.slice(0, max - 1)}…` : rest,
  ];
}

function wrapTick(max = 16) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return function Tick(props: any) {
    const x = Number(props?.x ?? 0);
    const y = Number(props?.y ?? 0);
    const lines = tickLines(String(props?.payload?.value ?? ""), max);
    return (
      <text textAnchor="end" fill="var(--chart-axis)" fontSize={12}>
        {lines.map((line, i) => (
          <tspan key={i} x={x} y={y + 4 + (i - (lines.length - 1) / 2) * 14}>
            {line}
          </tspan>
        ))}
      </text>
    );
  };
}

function useIsNarrow(breakpointPx = 640) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpointPx - 1}px)`);
    const apply = () => setNarrow(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [breakpointPx]);
  return narrow;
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
  const narrow = useIsNarrow();
  const rows = items.slice(0, maxRows);
  if (!rows.length) return null;

  // Mobil: Recharts Y-axis + LabelList sig‘maydi — RankedList ixchamroq.
  if (narrow) {
    return (
      <RankedList
        items={rows}
        formatValue={formatValue}
        maxRows={maxRows}
        includeZero
      />
    );
  }

  const height = Math.max(rows.length * 40, 80);
  // Eng uzun summa ham sig'sin: qat'iy 64px da «1 349 842,44 so'm» kesilardi.
  const labelRoom = Math.max(
    64,
    ...rows.map((r) => formatValue(r.value).length * 6.6 + 12),
  );
  return (
    <div className="h-full w-full min-w-0 max-w-full">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 0, right: labelRoom, left: 4, bottom: 0 }}
          barCategoryGap={10}
        >
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="label"
            width={140}
            tickLine={false}
            axisLine={false}
            tick={wrapTick(22)}
          />
          <Tooltip
            cursor={{ fill: "var(--chart-grid)", opacity: 0.4 }}
            wrapperStyle={CHART_TOOLTIP_WRAPPER_STYLE}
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
    </div>
  );
}

/** Vertikal ustunlar (sinab ko‘rish / kam kategoriya). */
export function VBarChart({
  items,
  formatValue = (n) => String(n),
  height = 260,
}: {
  items: BarItem[];
  formatValue?: (n: number) => string;
  height?: number;
}) {
  const { locale } = useTranslation();
  const tickFormatter = useCallback(
    (n: number) => formatCompactNumber(n, locale),
    [locale],
  );
  const rows = items.filter((r) => r.value >= 0);
  if (!rows.length) return null;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={rows}
        margin={{ top: 28, right: 12, left: 4, bottom: 48 }}
        barCategoryGap="28%"
      >
        <CartesianGrid
          vertical={false}
          stroke="var(--chart-grid)"
          strokeDasharray="3 6"
        />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          interval={0}
          tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
          angle={-28}
          textAnchor="end"
          height={56}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={locale === "en" ? 40 : 58}
          tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
          tickFormatter={tickFormatter}
        />
        <Tooltip
          cursor={{ fill: "var(--chart-grid)", opacity: 0.35 }}
          wrapperStyle={CHART_TOOLTIP_WRAPPER_STYLE}
          content={<ChartTooltip valueFormatter={formatValue} />}
        />
        <Bar
          dataKey="value"
          radius={[8, 8, 0, 0]}
          maxBarSize={48}
          minPointSize={3}
        >
          {rows.map((r, i) => (
            <Cell key={i} fill={r.colorVar ?? SERIES[i % SERIES.length]} />
          ))}
          <LabelList
            dataKey="value"
            position="top"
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
  legendBelow = false,
  legendIncludeZero = true,
}: {
  slices: DonutSlice[];
  centerLabel?: string;
  centerValue?: string;
  formatValue?: (n: number) => string;
  /** Faqat maxsus joylar uchun (masalan: orders WIP). */
  size?: number;
  compact?: boolean;
  /** Tor kartochkalarda legend doim pastga. Mobilida baribir pastga tushadi. */
  legendBelow?: boolean;
  /** 0 qiymatli qatorlar ham legendda (default: true). */
  legendIncludeZero?: boolean;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const data = slices.filter((s) => s.value > 0);
  const legendSlices = legendIncludeZero ? slices : data;
  const outer = size === 168 ? 78 : Math.round(size * 0.46);
  const inner = size === 168 ? 54 : Math.round(size * 0.32);
  const large = size > 168;
  return (
    <div
      className={cn(
        "flex w-full min-w-0 flex-col items-center gap-4",
        !legendBelow && "sm:flex-row sm:flex-wrap sm:items-center sm:gap-5",
      )}
    >
      <div
        className="relative isolate shrink-0"
        style={{ width: size, height: size }}
      >
        {centerValue || centerLabel ? (
          <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center px-3 text-center">
            {centerValue && (
              <span
                className={cn(
                  "line-clamp-2 w-full max-w-[75%] text-balance font-semibold tabular-nums leading-tight",
                  large ? "text-base" : "text-xs sm:text-sm",
                )}
                title={centerValue}
              >
                {/* «so'm» oldidagi bo'linmas bo'shliq — oddiyga: birlik pastki qatorga tushadi. */}
                {centerValue.replace(/[\u00a0\u202f](?=\D+$)/, " ")}
              </span>
            )}
            {centerLabel && (
              <span
                className={cn(
                  "mt-0.5 w-full max-w-[85%] truncate leading-tight text-muted-foreground",
                  large ? "text-[11px]" : "text-[10px]",
                )}
                title={centerLabel}
              >
                {centerLabel}
              </span>
            )}
          </div>
        ) : null}
        <div className="relative z-10 size-full">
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
                wrapperStyle={CHART_TOOLTIP_WRAPPER_STYLE}
                content={<ChartTooltip valueFormatter={formatValue} />}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div
        className={cn(
          "grid w-full min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center sm:grid-cols-[auto_minmax(0,1fr)_2.75rem_minmax(5.5rem,auto)] gap-x-2.5 overflow-hidden",
          compact ? "gap-y-1.5" : "gap-y-2",
          // Karta tor bo'lsa ro'yxat doira yonida siqilmaydi — ostiga tushadi.
          !legendBelow && "sm:basis-72",
        )}
      >
        {legendSlices.map((s, i) => {
          const pct = total > 0 ? (s.value / total) * 100 : 0;
          const colorIdx = slices.indexOf(s);
          const isZero = s.value <= 0;
          const rowClass = cn(
            "text-sm",
            compact && "leading-snug",
            isZero && "opacity-55",
          );
          return (
            <div key={`${s.label}-${i}`} className="contents">
              <span
                className={cn("size-2.5 shrink-0 self-center rounded-full", rowClass)}
                style={{
                  backgroundColor:
                    s.colorVar ??
                    SERIES[(colorIdx >= 0 ? colorIdx : i) % SERIES.length],
                }}
              />
              <span
                className={cn("line-clamp-3 min-w-0 break-words leading-snug text-muted-foreground sm:line-clamp-2", rowClass)}
                title={s.label}
              >
                {s.label}
              </span>
              <span
                className={cn(
                  "hidden text-right tabular-nums text-muted-foreground sm:block",
                  rowClass,
                )}
              >
                {pct.toFixed(0)}%
              </span>
              <span
                className={cn(
                  "text-right font-semibold tabular-nums",
                  rowClass,
                )}
              >
                {formatValue(s.value)}
                {/* Telefonda foiz summa ostida — nomga joy qolsin. */}
                <span className="block text-xs font-normal text-muted-foreground sm:hidden">
                  {pct.toFixed(0)}%
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Ulush chizig'i — bitta butunning qismlari (masalan «mijozdan / sexda»,
 * «jarima / ish haqi»). KPI kartasining `sub` qatoriga sig'adigan darajada
 * ixcham: ingichka chiziq va ostida rangli nuqtali izoh. Nol qism chizilmaydi.
 */
export function SplitMeter({
  parts,
  formatValue = (n) => String(n),
}: {
  /** `color` — palitra o'zgaruvchisi (`var(--c1)` … `var(--c8)`). */
  parts: { label: string; value: number; color: string }[];
  formatValue?: (n: number) => string;
}) {
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((s, p) => s + p.value, 0);
  if (total <= 0) return null;
  return (
    <div className={cn(CHART_PALETTE, 'w-full space-y-1.5')}>
      <div className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted">
        {shown.map((p) => (
          <span
            key={p.label}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(p.value / total) * 100}%`, backgroundColor: p.color }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
        {shown.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="size-1.5 rounded-full" style={{ backgroundColor: p.color }} />
            {p.label}
            <span className="font-medium tabular-nums text-foreground">{formatValue(p.value)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
