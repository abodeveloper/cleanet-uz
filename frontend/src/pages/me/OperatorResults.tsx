import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { DateRangeFilter, type DateRangeValue } from '@/components/common/DateRangeFilter';
import { HintedLabel } from '@/components/common/HintedLabel';
import { GrowthPill } from '@/components/charts';
import { WeeklySpeedChart } from '@/components/customer-results/WeeklySpeedChart';
import { MyTodoList } from '@/components/order-requests/MyTodoList';
import { compactRange } from '@/components/reports/compact-range';
import { OperatorProductivityCharts } from '@/components/reports/OperatorProductivityCharts';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn, formatMoney, formatNumber } from '@/lib/utils';
import {
  myLeadVerdict,
  useMyLeadResults,
  useMyWorkforceDetail,
  weeklySpeedVerdict,
  type MyLeadReport,
  type WorkforceDetail,
} from '@/modules/reports';

const K = 'myLeads';
const WEEKS = 6;
const CARD = 'rounded-xl bg-card shadow-[var(--shadow-card)]';
const pct = (part: number, total: number) => (total > 0 ? `${Math.round((part / total) * 100)}%` : '—');

/**
 * Operatorning «Natijalarim» sahifasi (maket `2026-12-23-operator-*.png`):
 * xulosa → hozir kim kutyapti → javob tezligi va sabablar → o'zi ochgan
 * buyurtmalar. Murojaat raqamlari rahbar ko'radigani bilan bir hisobdan.
 */
export function OperatorResults() {
  const [range, setRange] = useState<DateRangeValue>({ period: 'thisMonth', dateFrom: '', dateTo: '' });
  const leads = useMyLeadResults(range).data;
  const work = useMyWorkforceDetail(range).data;
  return (
    <div className="space-y-6">
      <div className="flex sm:justify-end">
        <DateRangeFilter value={range} onChange={setRange} variant="solid" />
      </div>
      {leads ? <Verdict data={leads} /> : <LoadingState kind="data" />}
      <MyTodoList />
      {leads ? (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <WeeklySpeed data={leads} />
          <LossReasons data={leads} />
        </div>
      ) : null}
      {work?.scorecard.kind === 'operator' ? (
        <OwnOrders data={work} scorecard={work.scorecard} range={range} />
      ) : null}
    </div>
  );
}

function Verdict({ data }: { data: MyLeadReport }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { kpi, previous, team } = data;
  const v = myLeadVerdict(data);
  const time = (m: number | null) => (m == null ? '—' : formatDurationMinutes(m, t));
  const hasPrev = previous.took + previous.contacted > 0;
  const empty = kpi.took + kpi.contacted === 0;
  const count = (n: number) => t(`${K}.count`, { count: formatNumber(n) });
  const text = empty
    ? [t(`${K}.empty`)]
    : [
        t(`${K}.line`, { contacted: kpi.contacted, converted: kpi.converted }),
        kpi.medianFirstContactMin == null
          ? null
          : hasPrev && previous.medianFirstContactMin != null
            ? t(`${K}.speedPrev`, {
                time: time(kpi.medianFirstContactMin),
                prev: time(previous.medianFirstContactMin),
              })
            : t(`${K}.speed`, { time: time(kpi.medianFirstContactMin) }),
        v.lowRate ? t(`${K}.lowRate`, v.lowRate) : null,
      ];
  const stats = [
    {
      key: 'took',
      value: count(kpi.took),
      sub: hasPrev ? t(`${K}.prev`, { value: count(previous.took) }) : null,
    },
    {
      key: 'rate',
      value: pct(kpi.converted, kpi.contacted),
      sub: team
        ? t(`${K}.teamRate`, { value: pct(team.converted, team.contacted) })
        : hasPrev
          ? t(`${K}.prev`, { value: pct(previous.converted, previous.contacted) })
          : null,
    },
    {
      key: 'reply',
      value: time(kpi.medianFirstContactMin),
      sub: team
        ? t(`${K}.teamReply`, { value: time(team.medianFirstContactMin) })
        : hasPrev
          ? t(`${K}.prev`, { value: time(previous.medianFirstContactMin) })
          : null,
      warn: v.behind,
      hint: t(`${K}.hint.reply`),
    },
    {
      key: 'missed',
      value: count(kpi.missedCallbacks),
      sub: hasPrev ? t(`${K}.prev`, { value: count(previous.missedCallbacks) }) : null,
      hint: t('customerResults.operator.missedHint'),
    },
  ];
  return (
    <section className={cn(CARD, 'p-4 sm:p-5')}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold leading-snug tracking-tight sm:text-xl">
          {t(`${K}.title.${empty ? 'none' : v.title}`)}
        </h2>
        {hasPrev && !empty ? (
          <span className="text-xs text-muted-foreground">
            {t('reports.workforce.compareWith', {
              range: compactRange(formatDateAbsolute(data.prevFrom), formatDateAbsolute(data.prevTo)),
            })}
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 max-w-[80ch] text-sm text-foreground/80">{text.filter(Boolean).join(' ')}</p>
      {empty ? null : (
        <dl className="mt-4 grid grid-cols-2 border-t border-divider lg:grid-cols-4 [&>*:nth-child(even)]:border-l [&>*:nth-child(even)]:pl-3.5 [&>*:nth-child(n+3)]:max-lg:border-t [&>*]:border-divider lg:[&>*:nth-child(n+2)]:border-l lg:[&>*:nth-child(n+2)]:pl-5">
          {stats.map((s) => (
            <div key={s.key} className="min-w-0 py-3.5 pr-3 lg:pb-0">
              <dt className="text-[13px] leading-snug text-muted-foreground">
                <HintedLabel label={t(`${K}.stat.${s.key}`)} hint={s.hint} />
              </dt>
              <dd
                className={cn(
                  'mt-0.5 break-words text-xl font-bold leading-tight tracking-tight tabular-nums sm:text-2xl',
                  s.warn && 'text-amber-800 dark:text-amber-400',
                )}
              >
                {s.value}
              </dd>
              {s.sub ? <dd className="mt-1 break-words text-[13px] leading-snug text-foreground/75">{s.sub}</dd> : null}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function WeeklySpeed({ data }: { data: MyLeadReport }) {
  const { t } = useTranslation();
  const weekly = data.weekly.slice(-WEEKS);
  const v = weeklySpeedVerdict(weekly);
  return (
    <section className="min-w-0 space-y-2.5">
      <h2 className="text-base font-semibold">{t(`${K}.weekly.title`)}</h2>
      <div className={cn(CARD, 'space-y-3 p-4 sm:p-5')}>
        <p className="text-sm">
          {v
            ? t(`${K}.weekly.${v.type}`, {
                from: formatDurationMinutes(v.from, t),
                to: formatDurationMinutes(v.to, t),
              })
            : t('customerResults.operator.weeklyFew')}
        </p>
        {v ? <WeeklySpeedChart weekly={weekly} mineLabel={t(`${K}.weekly.you`)} teamLabel={t(`${K}.weekly.team`)} /> : null}
      </div>
    </section>
  );
}

function LossReasons({ data }: { data: MyLeadReport }) {
  const { t } = useTranslation();
  const rows = data.declineReasons;
  const total = rows.reduce((n, r) => n + r.count, 0);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const name = (reason: string) => t(`orderRequests.declineReasons.${reason}`);
  // Ikki sabab teng bo'lsa «eng ko'p» deb bittasi aytilmaydi.
  const top = rows[0] && rows[0].count > (rows[1]?.count ?? 0) ? rows[0] : null;
  return (
    <section className="min-w-0 space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-base font-semibold">{t(`${K}.loss.title`)}</h2>
        {total ? <span className="text-sm text-muted-foreground">{t(`${K}.loss.total`, { count: total })}</span> : null}
      </div>
      <div className={cn(CARD, 'space-y-3 p-4 sm:p-5')}>
        <p className="text-sm">
          {!total
            ? t('customerResults.operator.reasonsNone')
            : top
              ? t(`${K}.loss.top`, { reason: name(top.reason), count: top.count, total })
              : t(`${K}.loss.spread`)}
        </p>
        {rows.length ? (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.reason} className="grid grid-cols-[8.5rem_1fr_1.75rem] items-center gap-3 text-sm sm:grid-cols-[10rem_1fr_2rem]">
                <span className="break-words leading-tight">{name(r.reason)}</span>
                <span className="block h-2.5">
                  <span className="block h-full rounded-r bg-amber-500" style={{ width: `${(r.count / max) * 100}%` }} />
                </span>
                <span className="text-right font-semibold tabular-nums">{r.count}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

function OwnOrders({
  data,
  scorecard: sc,
  range,
}: {
  data: WorkforceDetail;
  scorecard: Extract<WorkforceDetail['scorecard'], { kind: 'operator' }>;
  range: DateRangeValue;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const count = (n: number | string) => t(`${K}.count`, { count: formatNumber(Number(n)) });
  const facts = [
    { key: 'created', value: count(sc.ordersCreated), extra: <GrowthPill value={data.ordersCreatedGrowth} /> },
    {
      key: 'cancelled',
      value: count(sc.ordersCancelled),
      extra: sc.ordersCancelled ? t(`${K}.orders.cancelShare`, { value: pct(sc.ordersCancelled, sc.ordersCreated) }) : null,
    },
    { key: 'sum', value: formatMoney(sc.revenue), extra: <GrowthPill value={data.revenueGrowth} /> },
    { key: 'avg', value: formatMoney(Math.round(Number(sc.avgCheck))), extra: null },
    {
      key: 'perDay',
      value: count(sc.avgPerDay),
      extra: t('reports.workforce.activeDaysSub', { count: sc.activeDays }),
    },
  ];
  return (
    <section className="space-y-2.5">
      <h2 className="text-base font-semibold">{t(`${K}.orders.title`)}</h2>
      <div className={cn(CARD, 'overflow-hidden')}>
        <dl className="grid grid-cols-2 lg:grid-cols-5 [&>*:nth-child(even)]:max-lg:border-l [&>*:nth-child(n+3)]:max-lg:border-t [&>*]:border-divider max-lg:[&>*:last-child]:col-span-2 lg:[&>*:nth-child(n+2)]:border-l">
          {facts.map((f) => (
            <div key={f.key} className="min-w-0 px-4 py-3.5 sm:px-5">
              <dt className="text-[13px] leading-snug text-muted-foreground">{t(`${K}.orders.${f.key}`)}</dt>
              <dd className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums">
                {f.value.replace(/\u00A0(?=\D+$)/, ' ')}
              </dd>
              {f.extra ? <dd className="mt-1 text-[13px] leading-snug text-muted-foreground">{f.extra}</dd> : null}
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider px-4 py-3 text-sm sm:px-5">
          <span className="min-w-0 text-muted-foreground">{t(`${K}.orders.daysHint`)}</span>
          <Button variant="outline" className="max-sm:w-full" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {t(`${K}.orders.${open ? 'hideDays' : 'showDays'}`)}
            <ChevronDown className={cn('transition-transform', open && 'rotate-180')} aria-hidden />
          </Button>
        </div>
      </div>
      {open ? (
        <OperatorProductivityCharts
          dailyTrend={data.dailyTrend}
          scorecard={sc}
          withPay={false}
          workerId="me"
          range={range}
        />
      ) : null}
    </section>
  );
}
