import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';
import {
  displayVersion,
  goalReachedCount,
  measuredOf,
  progressRatio,
  ruleState,
  unitOfMetric,
  useIncentiveDays,
  useIncentiveProgress,
  useIncentiveRules,
  useIncentiveT,
  type IncentiveDayRow,
  type IncentiveRule,
  rewardKindKey,
  tierLabelKey,
} from '@/modules/incentives';
import { canAccessFinance } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';
import {
  Badge,
  Card,
  EmptyState,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Rag'bat qoidasi — mobilda O'QISH: joriy davr, shartlar va natijalar.
 * Tahrir va bekor qilish web'da (`/incentives/:id`).
 */
export default function IncentiveDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const canView = canAccessFinance(role);
  const { data, isLoading } = useIncentiveRules(canView);
  const rule = (data ?? []).find((r) => r.id === id);

  useEffect(() => {
    if (role && !canView) router.replace('/');
  }, [canView, role, router]);

  return (
    <>
      <ScreenHeader
        title={rule?.name ?? t('incentives.page.title')}
        subtitle={
          rule
            ? [
                t(`incentives.metric.${rule.metric}`),
                t(`incentives.scope.${rule.scope}`),
                t(`incentives.period.${rule.period}`),
              ].join(' · ')
            : undefined
        }
        onBack={() => router.back()}
      />
      <Screen>
        {isLoading ? (
          <SkeletonList count={3} />
        ) : !rule ? (
          <EmptyState title={t('incentives.page.notFound')} />
        ) : (
          <RuleBody rule={rule} />
        )}
      </Screen>
    </>
  );
}

function RuleBody({ rule }: { rule: IncentiveRule }) {
  const unitKey = unitOfMetric(rule.metric);
  const t = useIncentiveT(unitKey);
  const { formatDateAbsolute } = useFormatDate();
  const state = ruleState(rule);
  const version = displayVersion(rule);
  const unit = t(`incentives.unit.${unitKey}`);
  const fixed = rule.rewardKind === 'fixed';
  const team = rule.scope === 'team';
  const { data: progress } = useIncentiveProgress(state === 'active' || state === 'ending');
  const p = (progress ?? []).find((x) => x.ruleId === rule.id);

  return (
    <>
      {state === 'ending' && rule.archiveEndsOn ? (
        <Text tone="muted">
          {t(`incentives.page.endingHint.${rule.period}`, {
            date: formatDateAbsolute(rule.archiveEndsOn),
          })}
        </Text>
      ) : null}
      {(state === 'active' || state === 'ending') && p ? (
        <Card className="gap-3">
          <Text variant="subheading">{t(`incentives.today.titles.${rule.period}`)}</Text>
          {team ? (
            <>
              <Text variant="title">
                {formatNumber(measuredOf(p))} / {formatNumber(p.next?.threshold ?? p.reached?.threshold ?? 0)} {unit}
              </Text>
              <View className="h-2.5 overflow-hidden rounded-full bg-muted">
                <View
                  className={p.reached ? 'h-full rounded-full bg-success' : 'h-full rounded-full bg-primary'}
                  style={{ width: `${Math.round(progressRatio(p) * 100)}%` }}
                />
              </View>
            </>
          ) : (
            <Text variant="bodyStrong">
              {goalReachedCount(p).count
                ? t('incentives.page.reachedOf', goalReachedCount(p))
                : t('incentives.page.noWork')}
            </Text>
          )}
          {(p.workers ?? []).filter((w) => w.eligible).map((w) => (
            <StatRow
              key={w.workerId}
              label={w.name ?? '—'}
              value={`${formatNumber(w.measure)} ${unit}${
                w.estimate > 0 ? ` · +${formatNumber(w.estimate)}` : ''
              }`}
              tone={w.estimate > 0 ? 'success' : 'default'}
            />
          ))}
          <Text variant="caption" tone="muted">
            {t('incentives.today.final')}
          </Text>
        </Card>
      ) : null}

      {version ? (
        <Card className="gap-2">
          <Text variant="subheading">{t('incentives.page.conditions')}</Text>
          <StatRow label={t('incentives.summary.reward')} value={t(rewardKindKey(rule.scope, rule.rewardKind))} />
          <StatRow
            label={t('incentives.summary.tiers')}
            value={version.tiers
              .map((tier) =>
                t(tierLabelKey(rule.scope, rule.rewardKind), {
                  threshold: formatNumber(tier.threshold),
                  reward: formatNumber(tier.reward),
                }),
              )
              .join('\n')}
          />
          {team ? (
            <StatRow
              label={t('incentives.summary.minimum')}
              value={
                version.minMeasure > 0
                  ? t('incentives.summary.minimumValue', { value: formatNumber(version.minMeasure) })
                  : t('incentives.summary.minimumNone')
              }
            />
          ) : null}
          <StatRow
            label={state === 'notStarted' ? t('incentives.summary.starts') : t('incentives.summary.since')}
            value={formatDateAbsolute(version.effectiveFrom)}
          />
        </Card>
      ) : null}

      {state === 'notStarted' && version ? (
        <Text tone="muted">
          {t('incentives.page.notStartedHint', { date: formatDateAbsolute(version.effectiveFrom) })}
        </Text>
      ) : (
        <Results rule={rule} />
      )}
    </>
  );
}

function Results({ rule }: { rule: IncentiveRule }) {
  const unitKey = unitOfMetric(rule.metric);
  const t = useIncentiveT(unitKey);
  const { data, isLoading } = useIncentiveDays(rule.id);
  const days = data ?? [];
  return (
    <View className="gap-2">
      <Text variant="subheading">{t(`incentives.actions.resultsBy.${rule.period}`)}</Text>
      {isLoading ? (
        <SkeletonList count={3} />
      ) : days.length === 0 ? (
        <Text tone="muted">{t('incentives.days.empty')}</Text>
      ) : (
        days.map((day) => <DayCard key={day.id} rule={rule} day={day} />)
      )}
    </View>
  );
}

function DayCard({ rule, day }: { rule: IncentiveRule; day: IncentiveDayRow }) {
  const unitKey = unitOfMetric(rule.metric);
  const t = useIncentiveT(unitKey);
  const { formatDateAbsolute } = useFormatDate();
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const team = rule.scope === 'team';
  const unit = t(`incentives.unit.${unitKey}`);
  const label =
    rule.period === 'day'
      ? formatDateAbsolute(day.dayKey)
      : `${formatDateAbsolute(day.dayKey)} — ${formatDateAbsolute(day.periodTo ?? day.dayKey)}`;
  const evaluated = day.status === 'evaluated';
  const badge = !evaluated
    ? { tone: 'neutral' as const, label: t('incentives.days.skipped') }
    : day.tierThreshold == null
      ? day.pool > 0
        ? { tone: 'success' as const, label: t('incentives.days.pool', { pool: formatNumber(day.pool) }) }
        : {
            tone: 'neutral' as const,
            label: t(team ? 'incentives.days.notReached' : 'incentives.days.noneReached'),
          }
      : {
          tone: 'success' as const,
          label:
            day.rewardRate != null
              ? t('incentives.days.reached', { reward: formatNumber(day.rewardRate) })
              : t('incentives.days.reachedFixed', { pool: formatNumber(day.pool) }),
        };

  return (
    <Card className="gap-2">
      <Pressable
        disabled={!evaluated}
        onPress={() => setOpen((v) => !v)}
        className="gap-2"
      >
        <View className="flex-row items-center justify-between gap-2">
          <Text variant="bodyStrong">{label}</Text>
          {evaluated ? (
            <ChevronDown
              size={16}
              color={colors.mutedForeground}
              style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
            />
          ) : null}
        </View>
        <View className="flex-row flex-wrap items-center gap-2">
          <Badge tone={badge.tone} label={badge.label} />
          {evaluated ? (
            <Text variant="caption" tone="muted">
              {team
                ? t('incentives.days.team', { total: formatNumber(day.teamTotal) })
                : t('incentives.days.individual', {
                    reached: day.awards.filter((a) => a.qualified).length,
                    count: day.awards.length,
                  })}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {open
        ? day.awards.map((a) => (
            <StatRow
              key={a.id}
              label={a.workerName ?? '—'}
              value={`${formatNumber(a.measure)} ${unit} · ${
                a.status === 'cancelled'
                  ? t('incentives.days.cancelled')
                  : a.qualified
                    ? t('incentives.days.got', { amount: formatNumber(a.amount) })
                    : !team
                      ? t('incentives.days.goalMissed')
                      : day.tierThreshold != null
                        ? t('incentives.days.missed', { min: formatNumber(day.minimum) })
                        : t('incentives.days.noTier')
              }`}
              tone={a.qualified && a.status === 'active' ? 'success' : 'default'}
            />
          ))
        : null}
    </Card>
  );
}
