import { createContext, useContext, type ReactNode } from 'react';
import { createLibrary, defineComponent } from '@openuidev/react-lang';
import { z } from 'zod/v4';
import {
  AlertTriangle,
  BarChart3,
  CircleCheck,
  Clock,
  Download,
  Package,
  RefreshCw,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart as RBarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DonutChart } from '@/components/charts';
import { CHART_PALETTE, SERIES_HEX } from '@/components/charts/palette';
import { downloadExcelTable } from '@/lib/csv-export';
import { formatMoney } from '@/lib/number-format';
import { cn, formatCompactNumber } from '@/lib/utils';
import type { Locale } from '@/i18n/types';

/**
 * AI javobidagi VIZUAL BLOK kutubxonasi — OpenUI Lang komponentlari, lekin
 * Cleanet ko'rinishida (tokenlar, qorong'i rejim, mavjud grafiklar).
 * Komponent nomlari va argument TARTIBI server bilan bir xil:
 * `backend/.../tools/assistant-rich-ui.ts` (tekshiruv) va
 * `assistant-rich-ui-prompt.ts` (prompt) — guard `rich-ui-sync.spec.ts`.
 */

/** Jadval katagi va matn ichidagi havolalar — xabar tanasidan beriladi. */
export type RichUiEnv = {
  renderCell: (text: string) => ReactNode;
  excelLabel: string;
  exportTitle: string;
  totalLabel: string;
  locale: Locale;
};
export const RichUiEnvContext = createContext<RichUiEnv | null>(null);
const useEnv = () => useContext(RichUiEnvContext);

type Unit = 'som' | 'count' | 'percent';
const fmtValue = (unit: Unit | undefined, n: number) =>
  unit === 'som'
    ? formatMoney(n)
    : unit === 'percent'
      ? `${String(Math.round(n * 10) / 10).replace('.', ',')}%`
      : String(Math.round(n * 10) / 10);

/** ElementNode → uning nomlangan props'i (Series, Col, Kpi — ma'lumot). */
function propsOf<T>(node: unknown): T | null {
  if (node && typeof node === 'object' && 'props' in node) {
    return (node as { props: T }).props;
  }
  return null;
}

const ICONS: Record<string, LucideIcon> = {
  money: Wallet,
  orders: Package,
  clock: Clock,
  users: Users,
  refresh: RefreshCw,
  alert: AlertTriangle,
  check: CircleCheck,
  truck: Truck,
  chart: BarChart3,
};

const TONE_VALUE: Record<string, string> = {
  good: 'text-success',
  bad: 'text-destructive',
  warning: 'text-amber-600 dark:text-amber-400',
  neutral: 'text-foreground',
};

/** Ikonka o'rami — holat rangida, yumshoq fon (qiymat bilan bir ohang). */
const TONE_ICON: Record<string, string> = {
  good: 'bg-success/10 text-success',
  bad: 'bg-destructive/10 text-destructive',
  warning: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  neutral: 'bg-primary/10 text-primary',
};

const Block = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className="rounded-xl border border-border/70 bg-card px-3 pb-2 pt-2.5 shadow-xs">
    {title ? (
      <p className="mb-1.5 text-[12.5px] font-semibold text-foreground">{title}</p>
    ) : null}
    {children}
  </section>
);

// ── Komponentlar ────────────────────────────────────────────────────────────

const Kpi = defineComponent({
  name: 'Kpi',
  description: 'Bitta asosiy ko‘rsatkich kartasi',
  props: z.object({
    label: z.string(),
    value: z.string(),
    hint: z.string().optional(),
    icon: z.string().optional(),
    tone: z.string().optional(),
  }),
  component: ({ props }) => {
    const Icon = ICONS[props.icon ?? ''] ?? BarChart3;
    return (
      <div className="flex h-full min-w-0 items-center gap-3 rounded-xl border border-border/70 bg-card px-3 py-2.5 shadow-xs">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            TONE_ICON[props.tone ?? 'neutral'] ?? TONE_ICON.neutral,
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] text-muted-foreground">{props.label}</p>
          <p
            className={cn(
              'truncate text-[17px] font-semibold leading-tight tabular-nums',
              TONE_VALUE[props.tone ?? 'neutral'] ?? TONE_VALUE.neutral,
            )}
          >
            {props.value}
          </p>
          {props.hint ? (
            <p className="truncate text-[11.5px] text-muted-foreground">{props.hint}</p>
          ) : null}
        </div>
      </div>
    );
  },
});

const Kpis = defineComponent({
  name: 'Kpis',
  description: 'Asosiy ko‘rsatkichlar qatori',
  props: z.object({ items: z.array(Kpi.ref) }),
  component: ({ props, renderNode }) => (
    // 3 ta karta — bitta qatorda (2 + 1 bo'lib bo'sh katak qolmasin).
    <div
      className={cn(
        'grid grid-cols-1 gap-2',
        props.items.length === 3 ? 'sm:grid-cols-3' : props.items.length > 1 && 'sm:grid-cols-2',
      )}
    >
      {props.items.map((item, i) => (
        <div key={i} className="min-w-0 [&>*]:h-full">
          {renderNode(item)}
        </div>
      ))}
    </div>
  ),
});

const Series = defineComponent({
  name: 'Series',
  description: 'Grafik seriyasi',
  props: z.object({ name: z.string(), values: z.array(z.number()) }),
  component: () => null,
});

type SeriesProps = { name: string; values: number[] };
// Har grafikka ALOHIDA sxema: defineComponent sxemaga komponent nomini
// yopishtiradi, bitta ulashilgan obyektda BarChart nomi LineChart bilan bosilardi.
const chartProps = () => z.object({
  title: z.string().optional(),
  labels: z.array(z.string()),
  series: z.array(Series.ref),
  unit: z.string().optional(),
});

function seriesOf(nodes: unknown[]): SeriesProps[] {
  return nodes
    .map((n) => propsOf<SeriesProps>(n))
    .filter((s): s is SeriesProps => !!s && Array.isArray(s.values));
}

/** Grafik ichidagi raqam — qisqa («1,2 mln», «450 ming»), tooltipda to'liq. */
function useShort() {
  const env = useEnv();
  return (n: number) => formatCompactNumber(n, env?.locale ?? 'uz-Latn');
}

const tooltipProps = (unit: Unit | undefined) => ({
  formatter: (v: unknown, name: unknown) => [fmtValue(unit, Number(v)), String(name)] as [string, string],
  contentStyle: {
    fontSize: 12,
    borderRadius: 10,
    border: '1px solid var(--color-border, #e5e7eb)',
    background: 'var(--color-card, #fff)',
    color: 'var(--color-foreground, #111)',
    boxShadow: '0 4px 16px rgb(0 0 0 / 0.08)',
  },
  labelStyle: { fontWeight: 600, marginBottom: 2 },
  cursor: { fill: 'var(--chart-grid)', opacity: 0.5 },
});

/** Nomlar uzun (xizmat, xodim) — yotiq ustunlar; sana/qisqa yorliq — tik. */
const isCategoryAxis = (labels: string[]) =>
  labels.some((l) => l.length > 8) && !labels.every((l) => /^\d{1,2}[./]\d{1,2}/.test(l));

const BarChart = defineComponent({
  name: 'BarChart',
  description: 'Ustunli grafik (kunlar / toifalar)',
  props: chartProps(),
  component: ({ props, statementId }) => {
    const short = useShort();
    const series = seriesOf(props.series);
    const unit = props.unit as Unit | undefined;
    const data = props.labels.map((label, i) => {
      const row: Record<string, string | number> = { label };
      series.forEach((s, j) => (row[`s${j}`] = s.values[i] ?? 0));
      return row;
    });
    const single = series.length === 1;
    const gid = `rui-bar-${statementId ?? 'x'}`;
    const horizontal = isCategoryAxis(props.labels);
    // Kam ustun — qiymat ustun ustida yoziladi (o'qqa qarab izlash shart emas).
    const showValues = single && data.length <= 12;
    const height = horizontal ? Math.max(120, data.length * 34 + 24) : 220;
    const color = (j: number) => (single ? `url(#${gid})` : SERIES_HEX[j % SERIES_HEX.length]);
    return (
      <Block title={props.title}>
        <div className={CHART_PALETTE} style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <RBarChart
              data={data}
              layout={horizontal ? 'vertical' : 'horizontal'}
              margin={{ top: showValues && !horizontal ? 18 : 6, right: showValues && horizontal ? 56 : 8, left: horizontal ? 4 : -10, bottom: 0 }}
              barGap={3}
            >
              <defs>
                <linearGradient id={gid} x1="0" y1="0" x2={horizontal ? '1' : '0'} y2={horizontal ? '0' : '1'}>
                  <stop offset="0%" stopColor="#1baf7a" stopOpacity={horizontal ? 0.75 : 1} />
                  <stop offset="100%" stopColor="#1baf7a" stopOpacity={horizontal ? 1 : 0.55} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" horizontal={!horizontal} vertical={horizontal} />
              {horizontal ? (
                <>
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={118}
                    tick={{ fontSize: 12, fill: 'var(--chart-axis)' }}
                    tickLine={false}
                    axisLine={false}
                  />
                </>
              ) : (
                <>
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={false} minTickGap={6} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={false} width={44} allowDecimals={false} tickFormatter={short} />
                </>
              )}
              <Tooltip {...tooltipProps(unit)} />
              {!single ? <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} /> : null}
              {series.map((s, j) => (
                <Bar
                  key={j}
                  dataKey={`s${j}`}
                  name={s.name}
                  fill={color(j)}
                  radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]}
                  maxBarSize={horizontal ? 22 : 34}
                  isAnimationActive={false}
                  label={
                    showValues
                      ? {
                          position: horizontal ? 'right' : 'top',
                          fontSize: 11,
                          fill: 'var(--chart-ink)',
                          formatter: (v: unknown) => (Number(v) ? short(Number(v)) : ''),
                        }
                      : undefined
                  }
                />
              ))}
            </RBarChart>
          </ResponsiveContainer>
        </div>
      </Block>
    );
  },
});

const LineChart = defineComponent({
  name: 'LineChart',
  description: 'Chiziqli trend',
  props: chartProps(),
  component: ({ props, statementId }) => {
    const short = useShort();
    const series = seriesOf(props.series);
    const unit = props.unit as Unit | undefined;
    const data = props.labels.map((label, i) => {
      const row: Record<string, string | number> = { label };
      series.forEach((s, j) => (row[`s${j}`] = s.values[i] ?? 0));
      return row;
    });
    return (
      <Block title={props.title}>
        <div className={cn('h-[220px]', CHART_PALETTE)}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
              <defs>
                {series.map((_, j) => (
                  <linearGradient key={j} id={`rui-area-${statementId ?? 'x'}-${j}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={SERIES_HEX[(j + 1) % SERIES_HEX.length]} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={SERIES_HEX[(j + 1) % SERIES_HEX.length]} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={false} minTickGap={16} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} tickLine={false} axisLine={false} width={44} tickFormatter={short} />
              <Tooltip {...tooltipProps(unit)} cursor={{ stroke: 'var(--chart-grid)' }} />
              {series.length > 1 ? <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} /> : null}
              {series.map((s, j) => (
                <Area
                  key={j}
                  type="linear"
                  dataKey={`s${j}`}
                  name={s.name}
                  stroke={SERIES_HEX[(j + 1) % SERIES_HEX.length]}
                  strokeWidth={2.25}
                  fill={`url(#rui-area-${statementId ?? 'x'}-${j})`}
                  dot={data.length <= 31 ? { r: 2.5, strokeWidth: 0, fill: SERIES_HEX[(j + 1) % SERIES_HEX.length] } : false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Block>
    );
  },
});

const PieChart = defineComponent({
  name: 'PieChart',
  description: 'Ulush (donut)',
  props: z.object({
    title: z.string().optional(),
    labels: z.array(z.string()),
    values: z.array(z.number()),
    unit: z.string().optional(),
  }),
  component: ({ props }) => {
    const unit = props.unit as Unit | undefined;
    const total = props.values.reduce((a, b) => a + (Number(b) || 0), 0);
    const env = useEnv();
    return (
      <Block title={props.title}>
        <div className={cn('py-1', CHART_PALETTE)}>
          <DonutChart
            compact
            size={176}
            slices={props.labels.map((label, i) => ({ label, value: props.values[i] ?? 0 }))}
            formatValue={(n) => fmtValue(unit, n)}
            centerValue={unit === 'som' ? formatCompactNumber(total, env?.locale ?? 'uz-Latn') : fmtValue(unit, total)}
            centerLabel={env?.totalLabel}
            legendIncludeZero={false}
          />
        </div>
      </Block>
    );
  },
});

const Col = defineComponent({
  name: 'Col',
  description: 'Jadval ustuni',
  props: z.object({ header: z.string(), cells: z.array(z.string()) }),
  component: () => null,
});

type ColProps = { header: string; cells: string[] };

const Table = defineComponent({
  name: 'Table',
  description: 'Jadval (birinchi ustun — kalit)',
  props: z.object({ title: z.string().optional(), columns: z.array(Col.ref) }),
  component: ({ props }) => {
    const env = useEnv();
    const cols = props.columns
      .map((c) => propsOf<ColProps>(c))
      .filter((c): c is ColProps => !!c && Array.isArray(c.cells));
    const rows = Math.min(...cols.map((c) => c.cells.length));
    if (!cols.length || !Number.isFinite(rows)) return null;
    const download = () => {
      const day = new Date().toISOString().slice(0, 10);
      downloadExcelTable({
        filename: `ai-javob-${day}`,
        title: props.title || env?.exportTitle || 'AI',
        subtitle: day,
        headers: cols.map((c) => c.header),
        rows: Array.from({ length: rows }, (_, r) =>
          Object.fromEntries(cols.map((c) => [c.header, c.cells[r]])),
        ),
      });
    };
    return (
      <Block title={props.title}>
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                {cols.map((c, j) => (
                  <th
                    key={j}
                    className="whitespace-nowrap border-b border-border/70 px-2 py-1.5 text-left text-[12px] font-medium text-muted-foreground"
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rows }, (_, r) => (
                <tr key={r} className="border-b border-border/50 last:border-0">
                  {cols.map((c, j) => (
                    <td key={j} className={cn('px-2 py-1.5 align-top', j === 0 && 'whitespace-nowrap font-medium')}>
                      {env ? env.renderCell(c.cells[r]) : c.cells[r]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows > 0 && env ? (
          <button
            type="button"
            onClick={download}
            className="mt-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Download className="size-3" />
            {env.excelLabel}
          </button>
        ) : null}
      </Block>
    );
  },
});

const Stack = defineComponent({
  name: 'Stack',
  description: 'Bloklar ustma-ust',
  props: z.object({ children: z.array(z.any()) }),
  component: ({ props, renderNode }) => (
    <div className="space-y-2.5">
      {props.children.map((child, i) => (
        <div key={i}>{renderNode(child)}</div>
      ))}
    </div>
  ),
});

/** Server ro'yxati bilan bir xil (Stack — ildiz). */
export const RICH_UI_COMPONENT_NAMES = [
  'Kpis',
  'Kpi',
  'BarChart',
  'LineChart',
  'Series',
  'PieChart',
  'Table',
  'Col',
] as const;

export const richUiLibrary = createLibrary({
  components: [Stack, Kpis, Kpi, BarChart, LineChart, Series, PieChart, Table, Col],
  root: 'Stack',
});
