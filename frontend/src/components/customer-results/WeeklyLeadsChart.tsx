import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART_PALETTE } from '@/components/charts/palette';
import { cn } from '@/lib/utils';

export interface WeeklyLeadsRow {
  label: string;
  converted: number;
  other: number;
  /** Aylanish foizi — haftada 3 tadan kam murojaat bo'lsa `null`. */
  rate: number | null;
}

/**
 * Hafta bo'yicha murojaatlar: ustun — jami (pastki qismi buyurtma bo'lgani),
 * chiziq — buyurtmaga aylanish foizi (o'ng o'q).
 */
export function WeeklyLeadsChart({
  rows,
  labels,
}: {
  rows: WeeklyLeadsRow[];
  labels: { converted: string; other: string; rate: string };
}) {
  return (
    <div className={cn(CHART_PALETTE, 'space-y-2')}>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary" />
          {labels.converted}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-muted-foreground/30" />
          {labels.other}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded bg-[var(--c5)]" />
          {labels.rate}
        </span>
      </div>
      <ResponsiveContainer width="100%" height={240}>
        <ComposedChart data={rows} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 6" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
          />
          <YAxis
            yAxisId="n"
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
          />
          <YAxis
            yAxisId="p"
            orientation="right"
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
            width={36}
            tickFormatter={(v: number) => `${v}%`}
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
          />
          <Tooltip
            cursor={{ fill: 'var(--chart-grid)', opacity: 0.35 }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as WeeklyLeadsRow;
              return (
                <div className="rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-lg">
                  <div className="text-[11px] text-muted-foreground">{label}</div>
                  <div className="mt-1 tabular-nums">
                    {labels.converted}: <b>{row.converted}</b>
                  </div>
                  <div className="tabular-nums">
                    {labels.other}: <b>{row.other}</b>
                  </div>
                  {row.rate != null ? (
                    <div className="tabular-nums">
                      {labels.rate}: <b>{row.rate}%</b>
                    </div>
                  ) : null}
                </div>
              );
            }}
          />
          <Bar
            yAxisId="n"
            dataKey="converted"
            stackId="a"
            fill="var(--color-primary)"
            maxBarSize={44}
          />
          <Bar
            yAxisId="n"
            dataKey="other"
            stackId="a"
            fill="var(--chart-grid)"
            radius={[6, 6, 0, 0]}
            maxBarSize={44}
          />
          <Line
            yAxisId="p"
            dataKey="rate"
            type="monotone"
            stroke="var(--c5)"
            strokeWidth={2.5}
            dot={{ r: 3 }}
            connectNulls
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
