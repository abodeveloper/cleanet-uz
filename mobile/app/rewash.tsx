import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Percent, RotateCcw } from 'lucide-react-native';
import {
  rewashChargeNoteKey,
  rewashHasLimit,
  rewashLimitView,
  rewashRuleSentence,
  shiftMonth,
  useRewashOverview,
  type RewashLimit,
  type RewashRule,
} from '@/modules/payroll';
import { canAccessFinance } from '~/lib/role-access';
import { toBusinessDateKey } from '~/lib/format-date';
import { formatMoney } from '~/lib/format';
import { useCurrentRole } from '~/stores/auth-store';
import {
  Badge,
  Callout,
  Card,
  CardHeader,
  ChartFrame,
  EmptyState,
  IconButton,
  ListRow,
  RankBars,
  MetricCard,
  MetricGrid,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';

/**
 * «Qayta yuvish» — web `/rewash` ning mobil ko'zgusi. Faqat O'QISH:
 * qoidani o'zgartirish pul qarori, u web'da (rag'bat bilan bir xil).
 * Oyna — kalendar oyi; summalar xodim hisobidagi yozuvlarning o'zidan.
 */
export default function RewashScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const labels = useLabels();
  const { formatMonth, formatDateTime } = useFormatDate();
  const canView = canAccessFinance(role);
  const current = toBusinessDateKey(new Date()).slice(0, 7);
  const [month, setMonth] = useState(current);

  useEffect(() => {
    if (role && !canView) router.replace('/');
  }, [canView, role, router]);

  const { data, isLoading, refetch, isRefetching } = useRewashOverview(month);
  const [y, m] = month.split('-').map(Number);
  const withLimit = data ? rewashHasLimit(data.rule.mode) : false;

  return (
    <>
      <ScreenHeader title={t('rewashPage.title')} subtitle={t('rewashPage.subtitle')} />
      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {data ? <RuleSummary rule={data.rule} pending={data.pending ?? null} /> : null}

        <View className="flex-row items-center justify-center gap-2">
          <IconButton
            icon={ChevronLeft}
            accessibilityLabel={t('rewashPage.prevMonth')}
            onPress={() => setMonth(shiftMonth(month, -1))}
          />
          <Text variant="bodyStrong" className="min-w-36 text-center">
            {formatMonth(y!, m! - 1)}
          </Text>
          <IconButton
            icon={ChevronRight}
            accessibilityLabel={t('rewashPage.nextMonth')}
            disabled={month >= current}
            onPress={() => setMonth(shiftMonth(month, 1))}
          />
        </View>

        {isLoading || !data ? (
          <SkeletonList count={3} />
        ) : data.totals.returns === 0 ? (
          <EmptyState icon={RotateCcw} title={t('rewashPage.empty')} />
        ) : (
          <>
            {/* Sanoq va pul alohida gridda (MetricGrid shrift pog'onasi). */}
            <MetricGrid>
              <MetricCard
                label={t('rewashPage.metrics.returns')}
                value={String(data.totals.returns)}
                icon={RotateCcw}
                tone="warning"
              />
              <MetricCard
                label={t('rewashPage.metrics.rate')}
                value={data.totals.rate != null ? `${data.totals.rate}%` : '—'}
                icon={Percent}
                tone={data.totals.rate != null && data.totals.rate >= 10 ? 'destructive' : 'default'}
              />
            </MetricGrid>
            <Card>
              <StatRow
                label={t('rewashPage.metrics.total')}
                value={formatMoney(data.totals.total)}
                tone={data.totals.total > 0 ? 'destructive' : 'default'}
              />
              <StatRow
                label={t('rewashPage.workers.penalty')}
                value={formatMoney(data.totals.penalty)}
                tone="muted"
              />
              <StatRow
                label={t('rewashPage.workers.payBack')}
                value={formatMoney(data.totals.payBack)}
                tone="muted"
              />
            </Card>

            <ChartFrame
              title={t('rewashPage.reasons.title')}
              subtitle={t('rewashPage.reasons.hint')}
            >
              <RankBars
                data={data.reasons.map((r) => ({
                  label: labels.rewashCategories[r.category] ?? r.category,
                  value: r.count,
                }))}
                formatValue={(n) => t('rewashPage.reasons.count', { count: n })}
              />
            </ChartFrame>

            <Card>
              <CardHeader title={t('rewashPage.workers.title')} />
              {data.workers.map((w) => (
                <ListRow
                  key={w.workerId}
                  title={w.name}
                  subtitle={[
                    labels.roles[w.role] ?? w.role,
                    `${t('rewashPage.workers.returns')}: ${w.returns}${
                      w.handled != null ? ` / ${w.handled}` : ''
                    }${w.rate != null ? ` (${w.rate}%)` : ''}`,
                  ].join(' · ')}
                  right={
                    <View className="items-end gap-1">
                      <Text variant="bodyStrong">{formatMoney(w.total)}</Text>
                      {withLimit ? <LimitBadge limit={w.limit} /> : null}
                    </View>
                  }
                  onPress={() =>
                    router.push(`/users/${w.workerId}?tab=account&filter=penalty`)
                  }
                />
              ))}
            </Card>

            <Card>
              <CardHeader title={t('rewashPage.events.title')} />
              {data.events.map((e) => (
                <ListRow
                  key={`${e.orderItemId}-${e.returnedAt}`}
                  title={[
                    e.orderNumber != null ? `#${e.orderNumber}` : null,
                    e.serviceName,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  subtitle={[
                    formatDateTime(e.returnedAt),
                    e.source === 'shop'
                      ? t('reports.workforce.returnFromShop')
                      : t('reports.workforce.returnFromClient'),
                    e.category ? labels.rewashCategories[e.category] : null,
                    e.reason,
                    e.itemStatus ? labels.orderStatus[e.itemStatus] : null,
                    e.charges
                      .map((c) => {
                        const note = rewashChargeNoteKey(c.status);
                        return `${c.name} ${formatMoney(c.penalty + c.payBack)}${
                          note ? ` (${t(note)})` : ''
                        }`;
                      })
                      .join(', '),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onPress={() => router.push(`/orders/${e.orderId}`)}
                />
              ))}
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}

/** Amaldagi qoida — bir jumla; kutilayotgan o'zgarish bo'lsa u ham (web `RuleStrip`). */
function RuleSummary({ rule, pending }: { rule: RewashRule; pending: RewashRule | null }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const sentence = rewashRuleSentence(rule);
  const next = pending ? rewashRuleSentence(pending) : null;
  return (
    <View className="gap-2">
      <Callout
        tone={rule.enabled ? 'primary' : 'info'}
        title={t('rewashPage.rule.current')}
        description={[
          t(sentence.key, sentence.params),
          rule.enabled ? formatMoney(rule.amount) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />
      {pending && next ? (
        <Callout
          tone="info"
          title={t('rewashPage.pending.bannerTitle')}
          description={t('rewashPage.pending.bannerText', {
            date: formatDateAbsolute(pending.effectiveFrom!),
            rule: t(next.key, next.params),
          })}
        />
      ) : null}
    </View>
  );
}

function LimitBadge({ limit }: { limit: RewashLimit | null }) {
  const { t } = useTranslation();
  const view = rewashLimitView(limit);
  if (!view) return null;
  const tone = view.tone === 'danger' ? 'destructive' : view.tone === 'warning' ? 'warning' : 'neutral';
  return <Badge label={t(view.key, view.params)} tone={tone} />;
}
