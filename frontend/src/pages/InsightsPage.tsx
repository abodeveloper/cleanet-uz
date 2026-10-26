import { useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CircleCheckBig,
  Clock,
  Lightbulb,
  ListChecks,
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
  EmptyState,
  LoadingState,
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
  segmentTabsCountBadge,
} from '@/components/common';
import { HealthRulesDialog } from '@/components/insights/HealthRulesDialog';
import { InsightsForecastCard } from '@/components/insights/InsightsForecastCard';
import { InsightFindingCard } from '@/components/insights/InsightFindingCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { businessTodayYmd } from '@/lib/resolve-date-range';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { MetricCard, type MetricTone } from '@/pages/dashboard/_components';
import {
  insightsVerdict,
  metricChange,
  type InsightSummary,
  useAcknowledgeFinding,
  useInsightFindings,
  useInsightsKpi,
} from '@/modules/insights';
import { useAuthStore } from '@/stores/auth-store';
import { useAssistantUiStore } from '@/stores/assistant-ui-store';

const PERIODS = ['7', '30', '90'] as const;
type Period = (typeof PERIODS)[number];
const SECTIONS = ['open', 'resolved'] as const;
type Section = (typeof SECTIONS)[number];

/** Kalendar kunini suradi (`YYYY-MM-DD`, mintaqasiz — faqat sana). */
function shiftYmd(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/**
 * «Tahlil» — biznes qanday ketyapti. Bosh sahifa «bugun nima qilaman?»
 * deydi, bu sahifa — «qayerda kamchilik bor va u qachondan beri?».
 * Tartib: xulosa so'z bilan → ko'rsatkichlar (o'tgan davr bilan) →
 * muammolar. Raqamlarni server hisoblaydi (`business_day_stats`,
 * `business_findings`), sahifa faqat ko'rsatadi.
 */
export function InsightsPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const isOwner = role === 'company_admin';
  const openChat = useAssistantUiStore((s) => s.openChat);
  const [period, setPeriod] = useUrlTabs<Period>('period', PERIODS, '30');
  const [section, setSection] = useUrlTabs<Section>('section', SECTIONS, 'open');
  const [rulesOpen, setRulesOpen] = useState(false);

  const to = businessTodayYmd();
  const from = shiftYmd(to, -(Number(period) - 1));
  const kpi = useInsightsKpi(from, to);
  const open = useInsightFindings('open');
  const resolved = useInsightFindings('resolved', section === 'resolved');
  const ack = useAcknowledgeFinding();

  const verdict = insightsVerdict(open.data ?? []);
  const findings = section === 'open' ? open : resolved;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('insights.title')}
        description={t('insights.description')}
        icon={Lightbulb}
        showHelp={false}
        action={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setRulesOpen(true)}>
              <SlidersHorizontal className="size-4" />
              {t('insights.rules.button')}
            </Button>
            <Button type="button" onClick={() => openChat(t('assistant.healthPrompt'))}>
              <Sparkles className="size-4" />
              {t('insights.askAi')}
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="flex items-start gap-3 p-4">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-full',
              verdict.tone === 'ok'
                ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                : verdict.tone === 'critical'
                  ? 'bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400'
                  : 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
            )}
          >
            {verdict.tone === 'ok' ? (
              <CheckCircle2 className="size-5" />
            ) : (
              <AlertTriangle className="size-5" />
            )}
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className="text-base font-semibold leading-snug">
              {open.isLoading
                ? t('insights.verdict.loading')
                : verdict.tone === 'ok'
                  ? t(verdict.key)
                  : verdictText(t, verdict.critical, verdict.warning)}
            </p>
            <p className="text-sm text-muted-foreground">
              {t('insights.verdict.sub', { days: period })}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">
          {t('insights.metrics.title')}
        </h2>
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
        <LoadingState />
      ) : (
        <MetricsGrid
          cur={kpi.data.summary}
          prev={kpi.data.previous.summary}
          showMoney={isOwner}
        />
      )}

      <InsightsForecastCard />

      <Tabs value={section} onValueChange={(v) => setSection(v as Section)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="open" className={segmentTabsTrigger}>
              <ListChecks className="size-4 shrink-0 opacity-70" />
              {t('insights.sections.open')}
              {open.data?.length ? (
                <span className={segmentTabsCountBadge}>{open.data.length}</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="resolved" className={segmentTabsTrigger}>
              <CircleCheckBig className="size-4 shrink-0 opacity-70" />
              {t('insights.sections.resolved')}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {findings.isLoading ? (
        <LoadingState />
      ) : !findings.data?.length ? (
        <EmptyState
          icon={section === 'open' ? CheckCircle2 : CircleCheckBig}
          title={
            section === 'open'
              ? t('insights.empty.openTitle')
              : t('insights.empty.resolvedTitle')
          }
          description={
            section === 'open'
              ? t('insights.empty.openHint')
              : t('insights.empty.resolvedHint')
          }
        />
      ) : (
        <div className="space-y-3">
          {findings.data.map((f) => (
            <InsightFindingCard
              key={f.id}
              finding={f}
              acknowledging={ack.isPending && ack.variables === f.id}
              onAcknowledge={() => ack.mutate(f.id)}
              onAsk={() =>
                openChat(t('insights.finding.askPrompt', { title: f.title }))
              }
            />
          ))}
        </div>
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

function verdictText(t: T, critical: number, warning: number): string {
  if (critical > 0 && warning > 0) {
    return t('insights.verdict.both', { critical, warning });
  }
  if (critical > 0) return t('insights.verdict.critical', { count: critical });
  return t('insights.verdict.warning', { count: warning });
}

function hoursText(t: T, hours: number): string {
  if (hours < 24) return t('insights.units.hours', { hours: Math.round(hours) });
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours - days * 24);
  return rest > 0
    ? t('insights.units.daysHours', { days, hours: rest })
    : t('insights.units.days', { days });
}

/**
 * Ko'rsatkich kataklari — har birida o'tgan teng davr bilan farq.
 * Yaxshi tomonga — yashil, yomoniga — qizil; namuna kichik bo'lsa «—».
 */
function MetricsGrid({
  cur,
  prev,
  showMoney,
}: {
  cur: InsightSummary;
  prev: InsightSummary;
  showMoney: boolean;
}) {
  const { t } = useTranslation();

  const change = (
    c: number | null,
    p: number | null,
    higherIsBetter: boolean,
    kind: 'relative' | 'points' = 'relative',
  ) => {
    const ch = metricChange(c, p, higherIsBetter, kind);
    if (ch.pct == null) return t('insights.metrics.noCompare');
    if (ch.pct === 0) return t('insights.metrics.noChange');
    const value = `${ch.pct > 0 ? '↑ +' : '↓ −'}${formatNumber(Math.abs(ch.pct))}`;
    const text =
      kind === 'points'
        ? t('insights.metrics.changePoints', { value })
        : t('insights.metrics.changePct', { value });
    return (
      <span
        className={cn(
          ch.good === true && 'text-emerald-600 dark:text-emerald-400',
          ch.good === false && 'text-red-600 dark:text-red-400',
        )}
      >
        {text}
      </span>
    );
  };

  const pct = (v: number | null) => (v == null ? '—' : `${formatNumber(v)}%`);

  const cards: Array<{
    key: string;
    label: string;
    value: string;
    icon: typeof Banknote;
    tone: MetricTone;
    sub: React.ReactNode;
  }> = [
    ...(showMoney && cur.revenue != null
      ? [
          {
            key: 'revenue',
            label: t('insights.metrics.revenue'),
            value: formatMoney(cur.revenue),
            icon: Banknote,
            tone: 'green' as const,
            sub: change(cur.revenue, prev.revenue, true),
          },
        ]
      : []),
    {
      key: 'completed',
      label: t('insights.metrics.ordersCompleted'),
      value: formatNumber(cur.ordersCompleted),
      icon: CheckCircle2,
      tone: 'blue',
      sub: change(cur.ordersCompleted, prev.ordersCompleted, true),
    },
    {
      key: 'avgCheck',
      label: t('insights.metrics.avgCheck'),
      value: cur.avgCheck == null ? '—' : formatMoney(cur.avgCheck),
      icon: Receipt,
      tone: 'violet',
      sub: change(cur.avgCheck, prev.avgCheck, true),
    },
    {
      key: 'onTime',
      label: t('insights.metrics.onTime'),
      value: pct(cur.onTimePct),
      icon: Clock,
      tone: 'teal',
      sub: change(cur.onTimePct, prev.onTimePct, true, 'points'),
    },
    {
      key: 'lead',
      label: t('insights.metrics.leadTime'),
      value: cur.leadHoursAvg == null ? '—' : hoursText(t, cur.leadHoursAvg),
      icon: Timer,
      tone: 'default',
      sub: change(cur.leadHoursAvg, prev.leadHoursAvg, false),
    },
    {
      key: 'rewash',
      label: t('insights.metrics.rewash'),
      value: pct(cur.rewashPct),
      icon: RefreshCcw,
      tone: 'amber',
      sub: change(cur.rewashPct, prev.rewashPct, false, 'points'),
    },
    {
      key: 'cancel',
      label: t('insights.metrics.cancel'),
      value: pct(cur.cancelPct),
      icon: XCircle,
      tone: 'red',
      sub: change(cur.cancelPct, prev.cancelPct, false, 'points'),
    },
    {
      key: 'returning',
      label: t('insights.metrics.returning'),
      value: pct(cur.returningPct),
      icon: Repeat,
      tone: 'green',
      sub: change(cur.returningPct, prev.returningPct, true, 'points'),
    },
    {
      key: 'newCustomers',
      label: t('insights.metrics.newCustomers'),
      value: formatNumber(cur.newCustomers),
      icon: UserPlus,
      tone: 'blue',
      sub: change(cur.newCustomers, prev.newCustomers, true),
    },
    {
      key: 'area',
      label: t('insights.metrics.areaWashed'),
      value: t('insights.units.sqm', { value: formatNumber(cur.areaWashed) }),
      icon: Ruler,
      tone: 'teal',
      sub: change(cur.areaWashed, prev.areaWashed, true),
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
      {cards.map((c) => (
        <MetricCard
          key={c.key}
          label={c.label}
          value={c.value}
          icon={c.icon}
          tone={c.tone}
          sub={c.sub}
        />
      ))}
    </div>
  );
}
