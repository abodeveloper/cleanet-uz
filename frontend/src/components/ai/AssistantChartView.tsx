import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoney } from '@/lib/number-format';
import { formatCompactNumber } from '@/lib/utils';
import type { AssistantChart } from '@/modules/ai-assistant/api';

/** «Tahlil» sahifasi grafigi bilan bir rang (`InsightsTrendCard`). */
const COLOR = '#2a78d6';

/**
 * Javob ostidagi kichik grafik — ma'lumot tool natijasidan (server), model
 * matnidan emas. Trend — maydon chizig'i, solishtirish — yotiq ustunlar
 * (nomlar uzun: xizmat, xodim ismi).
 */
export function AssistantChartView({ chart }: { chart: AssistantChart }) {
  const fmt = (v: number) =>
    chart.unit === 'som' ? formatMoney(v) : String(Math.round(v * 10) / 10);
  const tooltip = (
    <Tooltip
      formatter={(v) => [fmt(Number(v)), chart.title]}
      contentStyle={{ fontSize: 12, borderRadius: 8 }}
      cursor={{ fill: 'var(--chart-grid)', opacity: 0.4 }}
    />
  );
  const barHeight = Math.max(90, chart.points.length * 26 + 16);

  return (
    <div className="rounded-lg border border-border/70 px-2 pb-1 pt-2">
      <p className="mb-1 px-1 text-[11px] font-semibold text-muted-foreground">
        {chart.title}
      </p>
      <div style={{ height: chart.kind === 'line' ? 130 : barHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          {chart.kind === 'line' ? (
            <AreaChart data={chart.points} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={12} />
              <YAxis
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                width={58}
                // Bo'linmaydigan bo'shliq: «600 ming» tor o'qda ikki qatorga
                // bo'linib, keyingi yozuvga yopishardi.
                tickFormatter={(v: number) => formatCompactNumber(v).replace(/ /g, '\u00a0')}
              />
              {tooltip}
              {/* Kunlik son — nuqtalar orasida «egri» yo'q: monotone chiziq 3 → 0
                  o'tishini silliq tushish qilib, oraliq kunlarni yolg'on ko'rsatardi. */}
              <Area
                type="linear"
                dataKey="value"
                stroke={COLOR}
                strokeWidth={2}
                dot={chart.points.length <= 14 ? { r: 2.5, fill: COLOR, strokeWidth: 0 } : false}
                fill={COLOR}
                fillOpacity={0.12}
                isAnimationActive={false}
              />
            </AreaChart>
          ) : (
            <BarChart
              data={chart.points}
              layout="vertical"
              margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
            >
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="label"
                width={96}
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              {tooltip}
              <Bar dataKey="value" fill={COLOR} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
