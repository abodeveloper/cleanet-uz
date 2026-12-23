import { useState } from 'react';
import {
  Banknote,
  BarChart3,
  CheckCircle2,
  Clock,
  Inbox,
  Lightbulb,
  Receipt,
  RefreshCcw,
  Repeat,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  Timer,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  LoadingState,
  PageHeader,
  SectionHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { ChangePill } from '@/components/insights/ChangePill';
import { HealthRulesDialog } from '@/components/insights/HealthRulesDialog';
import { InsightsProblemsPanel } from '@/components/insights/InsightsProblemsPanel';
import { InsightsTrendCard } from '@/components/insights/InsightsTrendCard';
import { Sparkline } from '@/components/insights/Sparkline';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { businessTodayYmd } from '@/lib/resolve-date-range';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { MetricCard, type MetricTone } from '@/pages/dashboard/_components';
import {
  sparkSeries,
  type InsightDay,
  type InsightSummary,
  type SparkMetric,
  useInsightsForecast,
  useInsightsKpi,
} from '@/modules/insights';
import { useAuthStore } from '@/stores/auth-store';
import { useAssistantUiStore } from '@/stores/assistant-ui-store';
import { useAiEnabled } from '@/modules/companies';

const PERIODS = ['7', '30', '90'] as const;
type Period = (typeof PERIODS)[number];

/** Kalendar kunini suradi (`YYYY-MM-DD`, mintaqasiz — faqat sana). */
function shiftYmd(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/**
 * «Tahlil» — biznes qanday ketyapti. Tartib rahbarning savollari bo'yicha:
 * 1) nima yomon va qayerda hal qilinadi (muammolar, har biri tugma bilan);
 * 2) o'syapmizmi (4 asosiy raqam, kunlik chiziq bilan);
 * 3) kunlik dinamika va prognoz (bitta grafik);
 * 4) qolgan ko'rsatkichlar ixcham ro'yxatda.
 * Raqamlarni server hisoblaydi, sahifa faqat ko'rsatadi.
 */
export function InsightsPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const isOwner = role === 'company_admin';
  const openChat = useAssistantUiStore((s) => s.openChat);
  // AI o'chiq korxonada sahifa ishlaydi (modelsiz), faqat chat tugmalari yo'q.
  const aiEnabled = useAiEnabled();
  const [period, setPeriod] = useUrlTabs<Period>('period', PERIODS, '30');
  const [rulesOpen, setRulesOpen] = useState(false);

  const today = businessTodayYmd();
  const from = shiftYmd(today, -(Number(period) - 1));
  const kpi = useInsightsKpi(from, today);
  const forecast = useInsightsForecast();

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('insights.title')}
        description={t('insights.description')}
        icon={Lightbulb}
        primary={
          aiEnabled
            ? {
                label: t('insights.askAi'),
                shortLabel: t('insights.askAiShort'),
                icon: Sparkles,
                onClick: () => openChat(t('assistant.healthPrompt')),
              }
            : null
        }
        menu={[{ label: t('insights.rules.button'), icon: SlidersHorizontal, onClick: () => setRulesOpen(true) }]}
      />

      <InsightsProblemsPanel
        onAsk={
          aiEnabled
            ? (f) =>
                openChat(t('insights.finding.askPrompt', { title: f.title }))
            : undefined
        }
      />

      <div className="flex flex-wrap items-end justify-between gap-2 pt-1">
        <div>
          <h2 className="text-base font-semibold">
            {t('insights.metrics.title')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t('insights.verdict.sub', { days: period })}
          </p>
        </div>
        <Tabs value={period} onValueChange={(v) => setPeriod(v as Period)}>
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              {PERIODS.map((p) => (
                <TabsTrigger key={p} value={p} className={segmentTabsTrigger}>
                  {t('insights.period.days', { days: p })}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
      </div>

      {kpi.isLoading || !kpi.data ? (
        <LoadingState kind="data" />
      ) : (
        <PrimaryMetrics
          cur={kpi.data.summary}
          prev={kpi.data.previous.summary}
          days={kpi.data.days}
          today={today}
          showMoney={isOwner}
        />
      )}

      <InsightsTrendCard
        kpi={kpi.data}
        forecast={forecast.data}
        today={today}
        showMoney={isOwner}
      />

      {kpi.data && (
        <SecondaryMetrics
          cur={kpi.data.summary}
          prev={kpi.data.previous.summary}
          showMoney={isOwner}
        />
      )}

      <HealthRulesDialog
        open={rulesOpen}
        onOpenChange={setRulesOpen}
        canEdit={isOwner}
        showMoney={isOwner}
      />
    </div>
  );
}

type T = ReturnType<typeof useTranslation>['t'];

function hoursText(t: T, hours: number): string {
  if (hours < 24)
    return t('insights.units.hours', { hours: Math.round(hours) });
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours - days * 24);
  return rest > 0
    ? t('insights.units.daysHours', { days, hours: rest })
    : t('insights.units.days', { days });
}

const pct = (v: number | null) => (v == null ? '—' : `${formatNumber(v)}%`);

type Metric = {
  key: string;
  label: string;
  value: string;
  icon: typeof Banknote;
  tone: MetricTone;
  change: React.ReactNode;
  hint?: string;
  spark?: SparkMetric;
};

/**
 * Asosiy 4 raqam — rahbar «o'syapmizmi?» ga birinchi qaraydigan joy.
 * Har birida o'tgan davr bilan farq va davr ichidagi kunlik chiziq.
 * Menejerda tushum yo'q — o'rniga yangi buyurtmalar.
 */
function PrimaryMetrics({
  cur,
  prev,
  days,
  today,
  showMoney,
}: {
  cur: InsightSummary;
  prev: InsightSummary;
  days: InsightDay[];
  today: string;
  showMoney: boolean;
}) {
  const { t } = useTranslation();
  const cards: Metric[] = [
    showMoney && cur.revenue != null
      ? {
          key: 'revenue',
          label: t('insights.metrics.revenue'),
          value: formatMoney(cur.revenue),
          icon: Banknote,
          tone: 'green',
          change: (
            <ChangePill cur={cur.revenue} prev={prev.revenue} higherIsBetter />
          ),
          spark: 'revenue',
        }
      : {
          key: 'created',
          label: t('insights.metrics.ordersCreated'),
          value: formatNumber(cur.ordersCreated),
          icon: Inbox,
          tone: 'green',
          change: (
            <ChangePill
              cur={cur.ordersCreated}
              prev={prev.ordersCreated}
              higherIsBetter
            />
          ),
          spark: 'ordersCreated',
        },
    {
      key: 'completed',
      label: t('insights.metrics.ordersCompleted'),
      value: formatNumber(cur.ordersCompleted),
      icon: CheckCircle2,
      tone: 'blue',
      change: (
        <ChangePill
          cur={cur.ordersCompleted}
          prev={prev.ordersCompleted}
          higherIsBetter
        />
      ),
      spark: 'ordersCompleted',
    },
    {
      key: 'onTime',
      label: t('insights.metrics.onTime'),
      hint: t('insights.metrics.onTimeHint'),
      value: pct(cur.onTimePct),
      icon: Clock,
      tone: 'teal',
      change: (
        <ChangePill
          cur={cur.onTimePct}
          prev={prev.onTimePct}
          higherIsBetter
          kind="points"
        />
      ),
      spark: 'onTime',
    },
    {
      key: 'rewash',
      label: t('insights.metrics.rewash'),
      value: pct(cur.rewashPct),
      icon: RefreshCcw,
      tone: 'amber',
      change: (
        <ChangePill
          cur={cur.rewashPct}
          prev={prev.rewashPct}
          higherIsBetter={false}
          kind="points"
        />
      ),
      spark: 'rewash',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <MetricCard
          key={c.key}
          label={c.label}
          hint={c.hint}
          icon={c.icon}
          tone={c.tone}
          // ReactNode: matnli qiymat («21 400 000 so'm») kichik shriftga tushmasin.
          value={
            // «so'm» sig'masa pastga tushadi, son hech qachon kesilmaydi.
            <span className="block text-xl font-semibold tabular-nums leading-tight tracking-tight sm:text-2xl lg:text-xl xl:text-2xl">
              {c.value.replace(/\u00A0(?=\D+$)/, ' ')}
            </span>
          }
          sub={
            <div className="space-y-2 pt-1">
              <div>{c.change}</div>
              {c.spark && (
                <Sparkline values={sparkSeries(days, c.spark, today)} />
              )}
            </div>
          }
        />
      ))}
    </div>
  );
}

/** Qolgan ko'rsatkichlar — ixcham ro'yxat: nom, qiymat, farq. */
function SecondaryMetrics({
  cur,
  prev,
  showMoney,
}: {
  cur: InsightSummary;
  prev: InsightSummary;
  showMoney: boolean;
}) {
  const { t } = useTranslation();
  const rows: Metric[] = [
    ...(showMoney
      ? [
          {
            key: 'created',
            label: t('insights.metrics.ordersCreated'),
            value: formatNumber(cur.ordersCreated),
            icon: Inbox,
            tone: 'green' as const,
            change: (
              <ChangePill
                cur={cur.ordersCreated}
                prev={prev.ordersCreated}
                higherIsBetter
              />
            ),
          },
        ]
      : []),
    {
      key: 'avgCheck',
      label: t('insights.metrics.avgCheck'),
      value: cur.avgCheck == null ? '—' : formatMoney(cur.avgCheck),
      icon: Receipt,
      tone: 'violet',
      change: (
        <ChangePill cur={cur.avgCheck} prev={prev.avgCheck} higherIsBetter />
      ),
    },
    {
      key: 'lead',
      label: t('insights.metrics.leadTime'),
      value: cur.leadHoursAvg == null ? '—' : hoursText(t, cur.leadHoursAvg),
      icon: Timer,
      tone: 'default',
      change: (
        <ChangePill
          cur={cur.leadHoursAvg}
          prev={prev.leadHoursAvg}
          higherIsBetter={false}
        />
      ),
    },
    {
      key: 'cancel',
      label: t('insights.metrics.cancel'),
      value: pct(cur.cancelPct),
      icon: XCircle,
      tone: 'red',
      change: (
        <ChangePill
          cur={cur.cancelPct}
          prev={prev.cancelPct}
          higherIsBetter={false}
          kind="points"
        />
      ),
    },
    {
      key: 'returning',
      label: t('insights.metrics.returning'),
      value: pct(cur.returningPct),
      icon: Repeat,
      tone: 'green',
      change: (
        <ChangePill
          cur={cur.returningPct}
          prev={prev.returningPct}
          higherIsBetter
          kind="points"
        />
      ),
    },
    {
      key: 'newCustomers',
      label: t('insights.metrics.newCustomers'),
      value: formatNumber(cur.newCustomers),
      icon: UserPlus,
      tone: 'blue',
      change: (
        <ChangePill
          cur={cur.newCustomers}
          prev={prev.newCustomers}
          higherIsBetter
        />
      ),
    },
    {
      key: 'area',
      label: t('insights.metrics.areaWashed'),
      value: t('insights.units.sqm', { value: formatNumber(cur.areaWashed) }),
      icon: Ruler,
      tone: 'teal',
      change: (
        <ChangePill
          cur={cur.areaWashed}
          prev={prev.areaWashed}
          higherIsBetter
        />
      ),
    },
  ];

  return (
    <Card>
      <SectionHeader icon={BarChart3} title={t('insights.metrics.more')} />
      <CardContent className="pt-0">
        <ul className="grid gap-x-8 sm:grid-cols-2">
          {rows.map((r) => (
            <li
              key={r.key}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-3 sm:flex-nowrap last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0"
            >
              <r.icon className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 text-sm text-muted-foreground">
                {r.label}
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {r.value}
              </span>
              {/* Telefonda o'zgarish alohida qatorda: yonma-yon tursa
                  ko'rsatkich nomiga joy qolmasdi («Yangi b…»). */}
              <span className="basis-full pl-7 sm:w-28 sm:shrink-0 sm:basis-auto sm:pl-0 sm:text-right">
                {r.change}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
