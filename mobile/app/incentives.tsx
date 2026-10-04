import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import {
  displayVersion,
  goalReachedCount,
  INCENTIVE_RULE_SECTIONS,
  measuredOf,
  periodEstimate,
  progressRatio,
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
import { canAccessFinance } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';
import {
  Badge,
  Card,
  EmptyState,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonList,
  Text,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';

const STATE_TONE = {
  active: 'success',
  paused: 'warning',
  ending: 'warning',
  archived: 'neutral',
  notStarted: 'info',
} as const;

/**
 * «Rag'batlar» — web `/incentives` ning mobil ko'zgusi. Mobilda faqat
 * O'QISH: qoida yaratish va rag'batni bekor qilish pul qarori, u web'da
 * (yo'qotish ishidagi tovon/jarima kabi). Tafsilot `/incentives/[id]` da.
 */
export default function IncentivesScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const canView = canAccessFinance(role);
  const [section, setSection] = useState<IncentiveRuleSection>('active');

  useEffect(() => {
    if (role && !canView) router.replace('/');
  }, [canView, role, router]);

  const { data, isLoading, refetch, isRefetching } = useIncentiveRules(canView);
  const { data: progress } = useIncentiveProgress();
  const rules = data ?? [];
  const shown = rules.filter((r) => ruleSection(r) === section);
  const count = (s: IncentiveRuleSection) => rules.filter((r) => ruleSection(r) === s).length;

  return (
    <>
      <ScreenHeader title={t('incentives.page.title')} subtitle={t('incentives.page.subtitle')} />
      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <SegmentedControl<IncentiveRuleSection>
          value={section}
          onChange={setSection}
          options={INCENTIVE_RULE_SECTIONS.map((s) => ({
            value: s,
            label: t(`incentives.page.sections.${s}`),
            count: count(s) || undefined,
          }))}
        />

        {isLoading ? (
          <SkeletonList count={3} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title={
              rules.length === 0
                ? t('incentives.empty')
                : t(`incentives.page.emptySection.${section}`)
            }
          />
        ) : (
          shown.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              progress={(progress ?? []).find((p) => p.ruleId === rule.id)}
              onOpen={() => router.push(`/incentives/${rule.id}`)}
            />
          ))
        )}
      </Screen>
    </>
  );
}

function RuleCard({
  rule,
  progress: p,
  onOpen,
}: {
  rule: IncentiveRule;
  progress: IncentiveProgress | undefined;
  onOpen: () => void;
}) {
  const t = useIncentiveT(unitOfMetric(rule.metric));
  const { formatDateAbsolute } = useFormatDate();
  const state = ruleState(rule);
  const version = displayVersion(rule);
  // Arxivlanayotgani joriy davrini oxirigacha ishlaydi.
  const live = (state === 'active' || state === 'ending') && !!p;
  const team = rule.scope === 'team';
  const unit = t(`incentives.unit.${unitOfMetric(rule.metric)}`);
  const estimate = p ? periodEstimate(p) : 0;
  const goal = p ? goalReachedCount(p) : { reached: 0, count: 0 };
  const target = p ? (p.next?.threshold ?? p.reached?.threshold ?? 0) : 0;

  return (
    <Card onPress={onOpen} className="gap-3">
      <View className="flex-row flex-wrap items-center gap-2">
        <Text variant="heading">{rule.name}</Text>
        {state !== 'active' ? (
          <Badge
            tone={STATE_TONE[state]}
            label={
              state === 'notStarted' && version
                ? t('incentives.status.notStarted', {
                    date: formatDateAbsolute(version.effectiveFrom),
                  })
                : state === 'ending' && rule.archiveEndsOn
                  ? t('incentives.status.ending', {
                      date: formatDateAbsolute(rule.archiveEndsOn),
                    })
                  : t(`incentives.status.${state}`)
            }
          />
        ) : null}
      </View>
      <Text tone="muted">
        {[
          t(`incentives.metric.${rule.metric}`),
          t(`incentives.scope.${rule.scope}`),
          t(`incentives.period.${rule.period}`),
        ].join(' · ')}
      </Text>

      {live ? (
        <View className="gap-2">
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="bodyStrong">
              {t(`incentives.today.titles.${rule.period}`)}:{' '}
              {team
                ? `${formatNumber(measuredOf(p))} / ${formatNumber(target)} ${unit}`
                : goal.count
                  ? t('incentives.page.reachedOf', goal)
                  : t('incentives.page.noWork')}
            </Text>
            <Text variant="bodyStrong" tone={estimate > 0 ? 'success' : 'muted'}>
              {estimate > 0 ? `≈ +${formatNumber(estimate)}` : '0'}{' '}
              {t('incentives.progress.currency')}
            </Text>
          </View>
          {team ? (
            <View className="h-2 overflow-hidden rounded-full bg-muted">
              <View
                className={p.reached ? 'h-full rounded-full bg-success' : 'h-full rounded-full bg-primary'}
                style={{ width: `${Math.round(progressRatio(p) * 100)}%` }}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
