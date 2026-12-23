import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BarChart3,
  Clock3,
  Percent,
  PhoneMissed,
  UsersRound,
  Wallet,
} from 'lucide-react';
import {
  Bar as RBar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageHeader, LoadingState, EmptyState } from '@/components/common';
import { DateRangeFilter, type DateRangeValue } from '@/components/common/DateRangeFilter';
import { CHART_PALETTE } from '@/components/charts/palette';
import { minutesText } from '@/components/customer-results/minutes-text';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { MetricCard } from '@/pages/dashboard/_components';
import { Bar, Section } from '@/pages/CustomerResultsPage';
import { useTranslation, useFormatDate } from '@/i18n';
import { cn, formatMoney, formatNumber } from '@/lib/utils';
import { useLeadOperatorReport, type LeadOperatorReport } from '@/modules/reports';

const K = 'customerResults.operator';

const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : null;

/**
 * «Natijalar → Operatorlar → <xodim>» — bitta operatorning natijasi jamoa
 * bilan solishtirib (2026-11-21, chizma bo'yicha): avval xulosa, keyin
 * raqamlar, haftalik javob tezligi, yo'qotish sabablari va ochiladigan
 * diqqat talab qiladigan murojaatlar.
 */
export function LeadOperatorPage() {
  const { t } = useTranslation();
  const { userId } = useParams();
  const [range, setRange] = useState<DateRangeValue>({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: '',
  });
  const { data, isLoading } = useLeadOperatorReport(userId, range);

  return (
    <div className="space-y-5">
      <PageHeader
        title={data?.person.name ?? t(`${K}.title`)}
        description={data ? t(`roles.${data.person.role}`) : undefined}
        icon={BarChart3}
        back={{ to: '/customer-results', label: t('customerResults.title') }}
        action={<DateRangeFilter value={range} onChange={setRange} variant="solid" />}
      />
      {isLoading || !data ? (
        <LoadingState kind="data" />
      ) : data.kpi.took + data.kpi.contacted === 0 ? (
        <EmptyState title={t(`${K}.empty`)} />
      ) : (
        <OperatorBody data={data} />
      )}
    </div>
  );
}

function OperatorBody({ data }: { data: LeadOperatorReport }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const k = data.kpi;
  const tm = data.team;
  const rate = pct(k.converted, k.contacted);
  const teamRate = pct(tm.converted, tm.contacted);
  const slower =
    k.medianFirstContactMin != null &&
    tm.medianFirstContactMin != null &&
    k.medianFirstContactMin > Math.max(10, tm.medianFirstContactMin * 1.5);
  const lowRate = rate != null && teamRate != null && k.contacted >= 5 && rate <= teamRate - 10;
  const listed = data.attention.length;
  const attentionTotal = k.slowReplies + k.missedCallbacks;

  const verdict = [
    slower
      ? t(`${K}.verdictSlow`, {
          mine: minutesText(k.medianFirstContactMin, t),
          team: minutesText(tm.medianFirstContactMin, t),
        })
      : null,
    lowRate ? t(`${K}.verdictLowRate`, { rate: rate ?? 0, team: teamRate ?? 0 }) : null,
    k.slowReplies >= 3
      ? t(`${K}.verdictSlowRows`, { count: k.slowReplies, converted: k.slowConverted })
      : null,
    k.missedCallbacks > 0 ? t(`${K}.verdictMissed`, { count: k.missedCallbacks }) : null,
  ].filter(Boolean);

  const sub = (text: string) => <span className="text-xs text-muted-foreground">{text}</span>;
  const bad = 'text-red-600 dark:text-red-400';

  return (
    <>
      <Section
        question={t(`${K}.question`)}
        verdict={verdict.length ? verdict.join(' ') : t(`${K}.verdictGood`)}
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <MetricCard
            label={t(`${K}.took`)}
            value={formatNumber(k.took)}
            icon={UsersRound}
            sub={sub(t(`${K}.contactedSub`, { count: k.contacted }))}
          />
          <MetricCard
            label={t(`${K}.rate`)}
            value={
              <span className={cn('text-2xl font-semibold tabular-nums', lowRate && bad)}>
                {rate == null ? '—' : `${rate}%`}
              </span>
            }
            icon={Percent}
            sub={teamRate == null ? undefined : sub(t(`${K}.teamAvg`, { value: `${teamRate}%` }))}
          />
          <MetricCard
            label={t(`${K}.firstReply`)}
            value={
              <span className={cn('text-2xl font-semibold tabular-nums', slower && bad)}>
                {minutesText(k.medianFirstContactMin, t)}
              </span>
            }
            icon={Clock3}
            sub={
              tm.medianFirstContactMin == null
                ? undefined
                : sub(t(`${K}.teamAvg`, { value: minutesText(tm.medianFirstContactMin, t) }))
            }
          />
          <MetricCard
            label={t(`${K}.missed`)}
            value={
              <span
                className={cn('text-2xl font-semibold tabular-nums', k.missedCallbacks > 0 && bad)}
              >
                {k.missedCallbacks}
              </span>
            }
            icon={PhoneMissed}
            hint={t(`${K}.missedHint`)}
          />
          <MetricCard
            label={t(`${K}.revenue`)}
            value={formatMoney(k.revenue)}
            icon={Wallet}
            sub={sub(t(`${K}.ordersSub`, { count: k.orders }))}
          />
        </div>
      </Section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <WeeklySpeed data={data} />
        <Section
          question={t(`${K}.reasonsQuestion`)}
          verdict={
            data.declineReasons.length
              ? t(`${K}.reasonsVerdict`, {
                  reason: t(`orderRequests.declineReasons.${data.declineReasons[0].reason}`),
                  count: data.declineReasons[0].count,
                })
              : t(`${K}.reasonsNone`)
          }
        >
          <div className="space-y-2.5">
            {data.declineReasons.map((r) => {
              const max = data.declineReasons[0].count || 1;
              return (
                <div key={r.reason} className="grid grid-cols-[10rem_1fr_2rem] items-center gap-3 text-sm">
                  <span className="break-words leading-tight">{t(`orderRequests.declineReasons.${r.reason}`)}</span>
                  <Bar value={(r.count / max) * 100} className="bg-amber-500" />
                  <span className="text-right tabular-nums">{r.count}</span>
                </div>
              );
            })}
          </div>
        </Section>
      </div>

      <Section
        question={t(`${K}.attentionQuestion`)}
        verdict={data.attention.length ? t(`${K}.attentionVerdict`) : t(`${K}.attentionNone`)}
      >
        {data.attention.length ? (
          <div className="overflow-x-auto">
            <Table className="min-w-[44rem]">
              <TableHeader>
                <TableRow>
                  <TableHead>{t(`${K}.col.customer`)}</TableHead>
                  <TableHead>{t(`${K}.col.channel`)}</TableHead>
                  <TableHead>{t(`${K}.col.came`)}</TableHead>
                  <TableHead>{t(`${K}.col.problem`)}</TableHead>
                  <TableHead>{t(`${K}.col.result`)}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.attention.map((a) => (
                  <TableRow key={`${a.kind}-${a.id}`}>
                    <TableCell>
                      <Link
                        to={`/order-requests?scope=all&id=${a.id}`}
                        className="font-medium hover:text-primary hover:underline"
                      >
                        {a.name ?? t('customers.unknownName')}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {t(`customerResults.channels.names.${a.channel}`)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{formatDateTime(a.createdAt)}</TableCell>
                    <TableCell className={cn('whitespace-nowrap', bad)}>
                      {a.kind === 'missed'
                        ? t(`${K}.missedAt`, {
                            at: a.callbackAt ? formatDateTime(a.callbackAt) : '—',
                          })
                        : t(`${K}.slowReply`, { time: minutesText(a.firstContactMin, t) })}
                    </TableCell>
                    <TableCell>
                      {a.status === 'declined' && a.declineReason
                        ? t(`orderRequests.declineReasons.${a.declineReason}`)
                        : t(`${K}.status.${a.status}`)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {attentionTotal > listed ? (
              <p className="pt-3 text-sm text-muted-foreground">
                {t(`${K}.attentionShown`, { shown: listed, total: attentionTotal })}
              </p>
            ) : null}
          </div>
        ) : null}
      </Section>
    </>
  );
}

function WeeklySpeed({ data }: { data: LeadOperatorReport }) {
  const { t } = useTranslation();
  const rows = data.weekly.map((w) => ({
    label: `${w.week.slice(8, 10)}.${w.week.slice(5, 7)}`,
    mine: w.mine,
    team: w.team,
  }));
  if (rows.filter((r) => r.mine != null).length < 2) {
    return (
      <Section question={t(`${K}.weeklyQuestion`)} verdict={t(`${K}.weeklyFew`)}>
        {null}
      </Section>
    );
  }
  return (
    <Section question={t(`${K}.weeklyQuestion`)} verdict={t(`${K}.weeklyVerdict`)}>
      <div className={cn(CHART_PALETTE, 'space-y-2')}>
        <div className="flex gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-primary" />
            {data.person.name}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 border-t-2 border-dashed border-foreground/60" />
            {t(`${K}.team`)}
          </span>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <ComposedChart data={rows} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 6" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
              tickFormatter={(v: number) =>
                v < 60
                  ? t('reports.leadFunnel.minutes', { count: Math.round(v) })
                  : t('reports.leadFunnel.hours', { count: Math.round(v / 60) })
              }
              width={56}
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
                      {data.person.name}: <b>{minutesText(r.mine, t)}</b>
                    </div>
                    <div>
                      {t(`${K}.team`)}: <b>{minutesText(r.team, t)}</b>
                    </div>
                  </div>
                );
              }}
            />
            <RBar dataKey="mine" fill="var(--color-primary)" radius={[6, 6, 0, 0]} maxBarSize={36} />
            <Line
              dataKey="team"
              type="monotone"
              stroke="#64748b"
              strokeDasharray="5 5"
              strokeWidth={1.5}
              dot={false}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );
}
