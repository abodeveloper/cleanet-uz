import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  Archive,
  Ban,
  Building2,
  CircleDollarSign,
  Clock,
  FlaskConical,
  Infinity as InfinityIcon,
  PauseCircle,
  ShieldAlert,
  Sparkles,
  TimerReset,
  Trash2,
  TrendingUp,
  UserX,
  Wallet,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  type PlatformDashboardPeriod,
  usePlatformDashboard,
} from '@/modules/platform-dashboard';
import {
  Badge,
  Card,
  CardHeader,
  ChartFrame,
  Divider,
  DonutChart,
  ListRow,
  MetricCard,
  MetricGrid,
  MiniBarChart,
  SegmentedControl,
  SkeletonMetrics,
  Text,
} from '~/components/ui';
import { AttentionRow } from '~/features/dashboard/AttentionRow';
import { SectionLabel } from '~/features/dashboard/HeroActionCard';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

const PERIOD_OPTIONS: PlatformDashboardPeriod[] = ['30', '90'];

/**
 * Platforma paneli — e'tibor birinchi, keyin portfolio raqamlari,
 * trendlar, ish navbati va platforma holati (web bilan bir xil tarkib).
 */
export function SuperAdminDashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { subscriptionState } = useLabels();
  const [period, setPeriod] = useState<PlatformDashboardPeriod>('30');
  const { data, isLoading } = usePlatformDashboard(period);

  if (isLoading) return <SkeletonMetrics count={4} />;
  if (!data) return null;

  const { attention, portfolio, worklist, health } = data;
  const periodLabel = t('dashboard.superAdmin.period.days', {
    count: data.periodDays,
  });

  const createdTrend = data.trends.companiesCreated.map((point) => ({
    label: point.date,
    value: point.count,
  }));
  const paymentsTrend = data.trends.paymentsReceived.map((point) => ({
    label: point.date,
    value: point.amount,
  }));
  const donutSlices = data.distribution
    .filter((row) => row.count > 0)
    .map((row) => ({
      label: subscriptionState[row.state] ?? row.state,
      value: row.count,
    }));

  return (
    <View className="gap-5">
      <View className="gap-2">
        <SectionLabel>{t('dashboard.superAdmin.section.attention')}</SectionLabel>
        <Card padded={false}>
          {/* Rahbari yo'q korxona umuman ishlay olmaydi — eng tepada. */}
          <AttentionRow
            label={t('dashboard.superAdmin.attention.noAdmin')}
            count={attention.noAdmin}
            icon={UserX}
            tone="destructive"
            emptyLabel={t('dashboard.superAdmin.attention.none')}
            onPress={() => router.push('/companies?admin=none')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.superAdmin.attention.expired')}
            count={attention.expired}
            icon={ShieldAlert}
            tone="destructive"
            emptyLabel={t('dashboard.superAdmin.attention.none')}
            onPress={() => router.push('/companies?expiry=expired')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.superAdmin.attention.grace')}
            count={attention.grace}
            icon={TimerReset}
            tone="destructive"
            emptyLabel={t('dashboard.superAdmin.attention.none')}
            onPress={() => router.push('/companies?expiry=grace')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.superAdmin.attention.expiringSoon')}
            count={attention.expiringSoon}
            icon={Clock}
            emptyLabel={t('dashboard.superAdmin.attention.none')}
            onPress={() => router.push('/companies?expiry=expiring')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.superAdmin.attention.suspended')}
            count={attention.suspended}
            icon={PauseCircle}
            emptyLabel={t('dashboard.superAdmin.attention.none')}
            onPress={() =>
              router.push('/companies?subscriptionStatus=suspended')
            }
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.superAdmin.attention.cancelled')}
            count={attention.cancelled}
            icon={Ban}
            tone="destructive"
            emptyLabel={t('dashboard.superAdmin.attention.none')}
            onPress={() =>
              router.push('/companies?subscriptionStatus=cancelled')
            }
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.superAdmin.attention.archived')}
            count={attention.archived}
            icon={Archive}
            emptyLabel={t('dashboard.superAdmin.attention.none')}
            onPress={() => router.push('/companies?archived=only')}
          />
          <Divider inset />
          <AttentionRow
            label={t('dashboard.superAdmin.attention.purgeReady')}
            count={attention.purgeReady}
            icon={Trash2}
            tone="destructive"
            emptyLabel={t('dashboard.superAdmin.attention.none')}
            onPress={() => router.push('/companies?archived=cleanup')}
          />
        </Card>
      </View>

      <View className="gap-2">
        <SectionLabel>{t('dashboard.superAdmin.section.portfolio')}</SectionLabel>
        <SegmentedControl<PlatformDashboardPeriod>
          value={period}
          onChange={setPeriod}
          options={PERIOD_OPTIONS.map((value) => ({
            value,
            label: t('dashboard.superAdmin.period.days', { count: value }),
          }))}
        />
        <MetricGrid>
          <MetricCard
            label={t('dashboard.superAdmin.stats.totalCompanies')}
            value={formatNumber(portfolio.total)}
            icon={Building2}
            tone="primary"
            onPress={() => router.push('/companies')}
          />
          <MetricCard
            label={t('dashboard.superAdmin.stats.activeSubscriptions')}
            value={formatNumber(portfolio.active)}
            icon={TrendingUp}
            tone="success"
            onPress={() => router.push('/companies?subscriptionStatus=active')}
          />
          <MetricCard
            label={t('dashboard.superAdmin.stats.trial')}
            value={formatNumber(portfolio.trial)}
            icon={FlaskConical}
            tone="warning"
            onPress={() => router.push('/companies?subscriptionStatus=trial')}
          />
          <MetricCard
            label={t('dashboard.superAdmin.stats.unlimited')}
            value={formatNumber(portfolio.unlimited)}
            icon={InfinityIcon}
            onPress={() => router.push('/companies?expiry=unlimited')}
          />
        </MetricGrid>
        {/* Pul va sanoq ikki gridda: bitta gridda shrift eng uzun qiymatga
            moslashadi — «9» ham «62 400 000 so'm» kabi mayda chiqib ketardi. */}
        <MetricGrid>
          <MetricCard
            label={t('dashboard.superAdmin.stats.mrr')}
            value={formatMoney(portfolio.mrr)}
            icon={CircleDollarSign}
            tone="success"
            hint={t('dashboard.superAdmin.hints.mrr')}
          />
          <MetricCard
            label={t('dashboard.superAdmin.stats.paidThisPeriod')}
            value={formatMoney(portfolio.paidThisPeriod)}
            icon={Wallet}
            hint={t('dashboard.superAdmin.stats.invoiceCount', {
              count: portfolio.invoiceCountThisPeriod,
            })}
          />
          {/* «Qancha pul xavf ostida» — bugun kimga qo'ng'iroq
              qilishning eng aniq o'lchovi. */}
          <MetricCard
            label={t('dashboard.superAdmin.stats.mrrAtRisk')}
            value={formatMoney(portfolio.mrrAtRisk)}
            icon={AlertTriangle}
            tone={portfolio.mrrAtRisk > 0 ? 'destructive' : 'default'}
            hint={t('dashboard.superAdmin.hints.mrrAtRisk')}
            onPress={() => router.push('/companies?expiry=expiring')}
          />
          <MetricCard
            label={t('dashboard.superAdmin.stats.newThisPeriod')}
            value={formatNumber(portfolio.newThisPeriod)}
            icon={Sparkles}
            hint={periodLabel}
          />
        </MetricGrid>
      </View>

      {createdTrend.some((point) => point.value > 0) ? (
        <ChartFrame
          title={t('dashboard.superAdmin.charts.companiesCreated')}
          subtitle={periodLabel}
          value={formatNumber(portfolio.newThisPeriod)}
        >
          <MiniBarChart data={createdTrend} tone="info" />
        </ChartFrame>
      ) : null}

      {paymentsTrend.some((point) => point.value > 0) ? (
        <ChartFrame
          title={t('dashboard.superAdmin.charts.payments')}
          subtitle={periodLabel}
          value={formatMoney(portfolio.paidThisPeriod)}
        >
          <MiniBarChart data={paymentsTrend} />
        </ChartFrame>
      ) : null}

      {donutSlices.length > 0 ? (
        <ChartFrame title={t('dashboard.superAdmin.charts.distribution')}>
          <DonutChart
            data={donutSlices}
            centerValue={formatNumber(portfolio.total)}
            centerLabel={t('common.fields.total')}
          />
        </ChartFrame>
      ) : null}

      <View className="gap-2">
        <SectionLabel>{t('dashboard.superAdmin.worklist.title')}</SectionLabel>
        <Card padded={false}>
          {worklist.length === 0 ? (
            <View className="p-4">
              <Text tone="muted">
                {t('dashboard.superAdmin.worklist.empty')}
              </Text>
            </View>
          ) : (
            worklist.map((row, index) => (
              <View key={row.companyId}>
                {index > 0 ? <Divider inset /> : null}
                <ListRow
                  title={row.name}
                  subtitle={t(
                    `dashboard.superAdmin.worklist.reasons.${row.reason}`,
                  )}
                  onPress={() => router.push(`/companies/${row.companyId}`)}
                  /* Holat pillasi qo'yilmaydi — sabab matni bilan bir xil
                     narsani aytadi va korxona nomini siqib qo'yardi. */
                  right={
                    row.monthlyFee ? (
                      <Text variant="caption" tone="muted">
                        {formatMoney(row.monthlyFee)}
                      </Text>
                    ) : undefined
                  }
                />
              </View>
            ))
          )}
        </Card>
      </View>

      <View className="gap-2">
        <SectionLabel>
          {t('dashboard.superAdmin.recentCompanies.title')}
        </SectionLabel>
        <Card padded={false}>
          {data.recentCompanies.map((company, index) => (
            <View key={company.id}>
              {index > 0 ? <Divider inset /> : null}
              <ListRow
                title={company.name}
                subtitle={[
                  subscriptionState[company.state] ?? company.state,
                  company.primaryAdmin?.fullName,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => router.push(`/companies/${company.id}`)}
              />
            </View>
          ))}
        </Card>
      </View>

      <Card>
        <CardHeader title={t('dashboard.superAdmin.section.health')} />
        <View className="flex-row flex-wrap gap-2">
          <Badge
            label={t('dashboard.superAdmin.health.telegram')}
            tone={health.telegramBotConfigured ? 'success' : 'warning'}
          />
          <Badge
            label={t('dashboard.superAdmin.health.ai')}
            tone={health.aiConfigured ? 'success' : 'warning'}
          />
          <Badge
            label={`${t('dashboard.superAdmin.health.warnDays')}: ${t('dashboard.superAdmin.health.daysValue', { count: health.warnDays })}`}
          />
          <Badge
            label={`${t('dashboard.superAdmin.health.graceDays')}: ${t('dashboard.superAdmin.health.daysValue', { count: health.graceDays })}`}
          />
        </View>
      </Card>
    </View>
  );
}
