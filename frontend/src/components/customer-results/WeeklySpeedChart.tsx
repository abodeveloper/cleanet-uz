import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART_PALETTE } from '@/components/charts/palette';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { minutesText } from './minutes-text';

/**
 * Birinchi javob vaqti hafta bo'yicha: ustun — xodim, punktir — jamoa.
 * Rahbar ko'radigan operator sahifasi va operatorning o'z sahifasi uchun bitta.
 */
export function WeeklySpeedChart({
  weekly,
  mineLabel,
  teamLabel,
}: {
  weekly: { week: string; mine: number | null; team: number | null }[];
  mineLabel: string;
  teamLabel: string;
}) {
  const { t } = useTranslation();
  const rows = weekly.map((w) => ({
    label: `${w.week.slice(8, 10)}.${w.week.slice(5, 7)}`,
    mine: w.mine,
    team: w.team,
  }));
  const hasTeam = rows.some((r) => r.team != null);
  return (
    <div className={cn(CHART_PALETTE, 'space-y-2')}>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary" />
          {mineLabel}
        </span>
        {hasTeam ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 border-t-2 border-dashed border-foreground/60" />
            {teamLabel}
          </span>
        ) : null}
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart data={rows} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 6" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            tickFormatter={(v: number) => (v === 0 ? '0' : minutesText(v, t))}
            width={64}
          />
          <Tooltip
            cursor={{ fill: 'var(--chart-grid)', opacity: 0.35 }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as (typeof rows)[number];
              return (
                <div className="rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-lg">
                  <div className="text-[11px] text-muted-foreground">{label}</div>
                  <div>
                    {mineLabel}: <b>{minutesText(r.mine, t)}</b>
                  </div>
                  {hasTeam ? (
                    <div>
                      {teamLabel}: <b>{minutesText(r.team, t)}</b>
                    </div>
                  ) : null}
                </div>
              );
            }}
          />
          <Bar dataKey="mine" fill="var(--color-primary)" radius={[6, 6, 0, 0]} maxBarSize={36} />
          {hasTeam ? (
            <Line
              dataKey="team"
              type="monotone"
              stroke="#64748b"
              strokeDasharray="5 5"
              strokeWidth={1.5}
              dot={false}
              connectNulls
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
