import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  CalendarDays,
  ChevronRight,
  Clock,
  Coins,
  Plus,
  Target,
  Trophy,
  User,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  EmptyState,
  PageHeader,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
  LoadingState,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { canManageIncentives } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import {
  goalReachedCount,
  INCENTIVE_RULE_SECTIONS,
  measuredOf,
  periodEstimate,
  rewardKindKey,
  ruleSection,
  ruleState,
  unitOfMetric,
  useIncentiveProgress,
  useIncentiveRules,
  useIncentiveT,
  type IncentiveProgress,
  type IncentiveRule,
  type IncentiveRuleSection,
} from '@/modules/incentives';
import { MetricCard } from '@/pages/dashboard/_components';
import { IncentiveProgressBar } from '@/components/incentives/IncentiveProgressBar';
import { IncentiveRuleDialog } from '@/components/incentives/IncentiveRuleDialog';
import {
  RULE_STATE_VARIANT,
  ruleStateLabel,
} from '@/components/incentives/IncentiveRuleDetail';
import { METRIC_ICON } from '@/components/incentives/incentive-icons';
import { useIncentivePeriodName } from '@/components/incentives/period-name';

type Section = IncentiveRuleSection;
const SECTIONS = INCENTIVE_RULE_SECTIONS;

/** Joriy davrda ishlayotgan qoida (arxivga o'tayotgani ham davri oxirigacha). */
function isLive(rule: IncentiveRule, p: IncentiveProgress | undefined): p is IncentiveProgress {
  const state = ruleState(rule);
  return (state === 'active' || state === 'ending') && !!p;
}

/** Rejaga (jamoa) yoki maqsadga (kamida bitta xodim) yetildimi. */
const isReached = (p: IncentiveProgress) =>
  p.scope === 'individual' ? goalReachedCount(p).reached > 0 : !!p.reached;

/**
 * «Rag'batlar» (`/incentives`) — Moliya guruhida, ish haqi ekranlari
 * yonida. Rag'bat SOZLAMA emas, boshqaruv ishi: jonli holat, natijalar
 * va pul amali (bekor qilish) bor.
 *
 * Tepada — uch raqam (`MetricCard`): faol qoidalar, rejaga yetganlar va
 * joriy davrlarda shu holatda yoziladigan JAMI; pastda qoidalar BIR XIL
 * tuzilishdagi kartochkalar to'rida. Ilgari har qoida turli balandlikdagi
 * qator edi, har birida «0 so'm · shu holatda yoziladi» takrorlanardi va
 * ustidagi izoh sarlavhani qaytarardi. Shartlar va natijalar tafsilotda
 * (`/incentives/:id`).
 */
export function IncentivesPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const canManage = canManageIncentives(role);
  const { data, isLoading } = useIncentiveRules();
  const { data: progress } = useIncentiveProgress();
  const [section, setSection] = useUrlTabs<Section>('section', SECTIONS, 'active');
  const [creating, setCreating] = useState(false);

  const rules = data ?? [];
  const progressOf = (rule: IncentiveRule) => (progress ?? []).find((p) => p.ruleId === rule.id);
  const counts = Object.fromEntries(
    SECTIONS.map((s) => [s, rules.filter((r) => ruleSection(r) === s).length]),
  ) as Record<Section, number>;
  const shown = rules.filter((r) => ruleSection(r) === section);

  const live = rules.flatMap((rule) => {
    const p = progressOf(rule);
    return isLive(rule, p) ? [{ rule, p }] : [];
  });
  const totalEstimate = live.reduce((sum, x) => sum + periodEstimate(x.p), 0);
  const reachedCount = live.filter((x) => isReached(x.p)).length;
  const teamCount = live.filter((x) => x.rule.scope === 'team').length;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('incentives.page.title')}
        description={t('incentives.page.subtitle')}
        icon={Trophy}
        action={
          canManage ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              {t('incentives.new')}
            </Button>
          ) : null
        }
      />

      {rules.length ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <MetricCard
            label={t('incentives.page.metrics.active')}
            value={live.length}
            icon={Zap}
            tone="teal"
            sub={t('incentives.page.metrics.activeSub', {
              team: teamCount,
              individual: live.length - teamCount,
            })}
          />
          <MetricCard
            label={t('incentives.page.metrics.reached')}
            value={`${reachedCount} / ${live.length}`}
            icon={Target}
            tone={reachedCount > 0 ? 'green' : 'default'}
            sub={t('incentives.page.metrics.reachedSub')}
          />
          <MetricCard
            className="col-span-2 lg:col-span-1"
            label={t('incentives.page.metrics.estimate')}
            value={
              <span className="text-lg font-semibold leading-none tracking-tight tabular-nums sm:text-xl">
                {totalEstimate > 0 ? `≈ ${formatNumber(totalEstimate)}` : '0'}{' '}
                <span className="text-sm font-medium text-muted-foreground">
                  {t('incentives.progress.currency')}
                </span>
              </span>
            }
            icon={Coins}
            tone={totalEstimate > 0 ? 'green' : 'default'}
            sub={t('incentives.page.metrics.estimateSub')}
          />
        </div>
      ) : null}

      <Tabs value={section} onValueChange={(v) => setSection(v as Section)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            {SECTIONS.map((s) => {
              const Icon = s === 'active' ? Zap : s === 'notStarted' ? Clock : Archive;
              return (
                <TabsTrigger key={s} value={s} className={segmentTabsTrigger}>
                  <Icon className="size-4 shrink-0 opacity-70" />
                  {t(`incentives.page.sections.${s}`)}
                  {counts[s] ? <span className={segmentTabsCountBadge}>{counts[s]}</span> : null}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>
      </Tabs>

      {isLoading ? (
        <LoadingState kind="data" />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title={
            rules.length === 0 ? t('incentives.empty') : t(`incentives.page.emptySection.${section}`)
          }
          description={rules.length === 0 ? t('incentives.emptyHint', { unit: 'm²' }) : undefined}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {shown.map((rule) => (
            <RuleCard key={rule.id} rule={rule} progress={progressOf(rule)} />
          ))}
        </div>
      )}

      {canManage ? (
        <IncentiveRuleDialog rule={null} open={creating} onOpenChange={setCreating} />
      ) : null}
    </div>
  );
}

/**
 * Qoida kartochkasi — to'rda hammasi BIR XIL tuzilishda: sarlavha, tur
 * chiplari, joriy davr bloki va pastda summa (`mt-auto` — yonma-yon
 * kartalarda summa bir chiziqda).
 */
function RuleCard({
  rule,
  progress: p,
}: {
  rule: IncentiveRule;
  progress: IncentiveProgress | undefined;
}) {
  const t = useIncentiveT(unitOfMetric(rule.metric));
  const { formatDateAbsolute } = useFormatDate();
  const periodName = useIncentivePeriodName();
  const state = ruleState(rule);
  const Icon = METRIC_ICON[rule.metric];
  const running = isLive(rule, p);
  const team = rule.scope === 'team';
  const unit = t(`incentives.unit.${unitOfMetric(rule.metric)}`);
  const estimate = running ? periodEstimate(p) : 0;
  const goal = running ? goalReachedCount(p) : { reached: 0, count: 0 };
  const target = running ? (p.next?.threshold ?? p.reached?.threshold ?? 0) : 0;
  const idle = state === 'paused' ? 'paused' : state === 'notStarted' ? 'notStarted' : 'archived';

  const chips = [
    { icon: team ? Users : User, label: t(`incentives.scope.${rule.scope}`) },
    { icon: CalendarDays, label: t(`incentives.period.${rule.period}`) },
    {
      icon: rule.rewardKind === 'fixed' ? Wallet : Coins,
      label: t(rewardKindKey(rule.scope, rule.rewardKind)),
    },
  ];

  return (
    <Link to={`/incentives/${rule.id}`} className="group block h-full">
      <Card
        className={cn(
          'h-full transition-shadow group-hover:shadow-md group-hover:ring-1 group-hover:ring-primary/20',
          state === 'archived' && 'opacity-80',
        )}
      >
        <CardContent className="flex h-full flex-col gap-3.5 p-4">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold leading-tight">
                <span className="truncate">{rule.name}</span>
                {state !== 'active' ? (
                  <Badge variant={RULE_STATE_VARIANT[state]}>
                    {ruleStateLabel(t, rule, formatDateAbsolute)}
                  </Badge>
                ) : null}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {t(`incentives.metric.${rule.metric}`)}
              </p>
            </div>
            <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <span
                key={c.label}
                className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground dark:bg-white/5"
              >
                <c.icon className="size-3.5" />
                {c.label}
              </span>
            ))}
          </div>

          {running ? (
            <div className="space-y-2 rounded-lg bg-muted/40 px-3 py-2.5 dark:bg-white/4">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="min-w-0 truncate text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {t(`incentives.today.titles.${rule.period}`)}
                  </span>
                  {rule.period === 'week' ? ` · ${periodName(p.periodFrom, 'week', false)}` : null}
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {team
                    ? `${formatNumber(measuredOf(p))} / ${formatNumber(target)} ${unit}`
                    : goal.count
                      ? t('incentives.page.reachedShort', goal)
                      : null}
                </span>
              </div>
              {team ? (
                <IncentiveProgressBar progress={p} />
              ) : goal.count ? (
                // Shaxsiy maqsad — chiziq: nechta xodim yetdi.
                <div className="h-2 overflow-hidden rounded-full bg-muted dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.round((goal.reached / goal.count) * 100)}%` }}
                  />
                </div>
              ) : (
                <p className="text-xs text-muted-foreground first-letter:uppercase">
                  {t('incentives.page.noWork')}
                </p>
              )}
            </div>
          ) : (
            <p className="rounded-lg bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground dark:bg-white/4">
              {t(`incentives.page.idle.${idle}`)}
            </p>
          )}

          <div className="mt-auto flex items-baseline justify-between gap-3 border-t border-border/50 pt-3 dark:border-white/10">
            <span className="text-xs text-muted-foreground">{t('incentives.page.estimateLabel')}</span>
            <span
              className={cn(
                'text-base font-bold tabular-nums',
                estimate > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground',
              )}
            >
              {estimate > 0 ? `≈ +${formatNumber(estimate)}` : '—'}
              {estimate > 0 ? (
                <span className="ml-1 text-xs font-medium">{t('incentives.progress.currency')}</span>
              ) : null}
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
