import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  TrendingUp,
  FlaskConical,
  AlertTriangle,
  Clock,
  PauseCircle,
  Archive,
  Trash2,
  Infinity as InfinityIcon,
  Wallet,
  Plus,
  Settings,
  Bot,
  Sparkles,
  Ban,
  TimerReset,
  UserX,
  Inbox,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import {
  usePlatformDashboard,
  type PlatformDashboardPeriod,
  type WorklistReason,
} from '@/modules/platform-dashboard';
import { useOutboxHealth } from '@/modules/platform-outbox/useOutbox';
import { useEskizHealth } from '@/modules/sms-balance';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  LoadingState,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
import {
  ChartCard,
  ChartEmpty,
  TrendChart,
  DonutChart,
} from '@/components/charts';
import { formatPhoneOrDash } from '@/lib/phone';
import { formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  DashboardHero,
  MetricCard,
  AttentionCard,
  SectionHeading,
} from './_components';

const PERIOD_OPTIONS: PlatformDashboardPeriod[] = ['30', '90'];

function worklistReasonKey(reason: WorklistReason): string {
  return `dashboard.superAdmin.worklist.reasons.${reason}`;
}

export function SuperAdminDashboard() {
  const { t } = useTranslation();
  const { formatDateTime, formatDate } = useFormatDate();
  const { subscriptionState } = useLabels();
  const user = useAuthStore((s) => s.user);
  const name = user?.fullName?.split(' ')[0] ?? '';
  const [period, setPeriod] = useState<PlatformDashboardPeriod>('30');

  const dashboardQuery = usePlatformDashboard(period, true);
  const outbox = useOutboxHealth();
  const eskiz = useEskizHealth();
  const eskizShort = eskiz.data?.shortfall ?? 0;
  const data = dashboardQuery.data;
  const loading = dashboardQuery.isLoading;

  const createdTrend =
    data?.trends.companiesCreated.map((p) => ({
      label: p.date,
      value: p.count,
    })) ?? [];
  const paymentsTrend =
    data?.trends.paymentsReceived.map((p) => ({
      label: p.date,
      value: p.amount,
    })) ?? [];
  const donutSlices =
    data?.distribution
      .filter((d) => d.count > 0)
      .map((d) => ({
        label: subscriptionState[d.state] ?? d.state,
        value: d.count,
      })) ?? [];

  return (
    <div className="space-y-6">
      <DashboardHero
        scene="heroPlatform"
        title={t('dashboard.welcome.title', { name })}
        subtitle={t('dashboard.superAdmin.heroSubtitle')}
        icon={Building2}
        cta={{
          to: '/companies',
          label: t('companies.actions.new'),
          icon: Plus,
        }}
        secondaryCta={{
          to: '/settings',
          label: t('nav.settings'),
          icon: Settings,
        }}
        aside={
          data ? (
            <div className="rounded-xl bg-white/10 px-4 py-3 backdrop-blur-sm sm:text-right">
              <p className="text-xs text-white/70">
                {t('dashboard.superAdmin.stats.mrr')}
              </p>
              <p className="text-lg font-bold tabular-nums">
                {formatMoney(data.portfolio.mrr)}
              </p>
            </div>
          ) : null
        }
      />

      {loading || !data ? (
        <LoadingState kind="data" />
      ) : (
        <>
          <div className="space-y-3">
            <SectionHeading>
              {t('dashboard.superAdmin.section.attention')}
            </SectionHeading>
            {/* Eskiz hisobi barcha korxonalarga bitta: pul yetmasa korxonalar
                to'lagan SMS ham ketmaydi. Faqat yetishmasa (2026-12-06). */}
            {eskizShort > 0 && (
              <InfoCallout
                tone="warning"
                title={t('dashboard.superAdmin.eskiz.title', {
                  sum: formatMoney(eskizShort),
                })}
              >
                <p>{t('dashboard.superAdmin.eskiz.body')}</p>
                <Button asChild size="sm" variant="outline" className="mt-2">
                  <Link to="/settings?tab=platform-sms">
                    {t('dashboard.superAdmin.eskiz.action')}
                  </Link>
                </Button>
              </InfoCallout>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Rahbari yo'q korxona umuman ishlay olmaydi — eng tepada. */}
              {/* Bajarilmagan fon ishi (bildirishnoma, sifat qo'ng'irog'i) — faqat
                  bor bo'lsa: «Hodisa navbati» menyuda yo'q, xabar shu yerda. */}
              {(outbox.data?.failed ?? 0) > 0 && (
                <AttentionCard
                  icon={Inbox}
                  label={t('dashboard.superAdmin.attention.outboxFailed')}
                  count={outbox.data?.failed ?? 0}
                  to="/platform/outbox?status=failed"
                  tone="red"
                  emptyLabel={t('dashboard.superAdmin.attention.none')}
                />
              )}
              <AttentionCard
                icon={UserX}
                label={t('dashboard.superAdmin.attention.noAdmin')}
                count={data.attention.noAdmin}
                to="/companies?admin=none"
                tone="red"
                emptyLabel={t('dashboard.superAdmin.attention.none')}
              />
              <AttentionCard
                icon={Clock}
                label={t('dashboard.superAdmin.attention.expiringSoon')}
                count={data.attention.expiringSoon}
                to="/companies?expiry=expiring"
                tone="amber"
                emptyLabel={t('dashboard.superAdmin.attention.none')}
              />
              <AttentionCard
                icon={TimerReset}
                label={t('dashboard.superAdmin.attention.grace')}
                count={data.attention.grace}
                to="/companies?expiry=grace"
                tone="amber"
                emptyLabel={t('dashboard.superAdmin.attention.none')}
              />
              <AttentionCard
                icon={AlertTriangle}
                label={t('dashboard.superAdmin.attention.expired')}
                count={data.attention.expired}
                to="/companies?expiry=expired"
                tone="red"
                emptyLabel={t('dashboard.superAdmin.attention.none')}
              />
              <AttentionCard
                icon={PauseCircle}
                label={t('dashboard.superAdmin.attention.suspended')}
                count={data.attention.suspended}
                to="/companies?subscriptionStatus=suspended"
                tone="violet"
                emptyLabel={t('dashboard.superAdmin.attention.none')}
              />
              <AttentionCard
                icon={Ban}
                label={t('dashboard.superAdmin.attention.cancelled')}
                count={data.attention.cancelled}
                to="/companies?subscriptionStatus=cancelled"
                tone="red"
                emptyLabel={t('dashboard.superAdmin.attention.none')}
              />
              <AttentionCard
                icon={Archive}
                label={t('dashboard.superAdmin.attention.archived')}
                count={data.attention.archived}
                to="/companies?archived=only"
                tone="default"
                emptyLabel={t('dashboard.superAdmin.attention.none')}
              />
              <AttentionCard
                icon={Trash2}
                label={t('dashboard.superAdmin.attention.purgeReady')}
                count={data.attention.purgeReady}
                to="/companies?archived=cleanup"
                tone="red"
                emptyLabel={t('dashboard.superAdmin.attention.none')}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionHeading>
                {t('dashboard.superAdmin.section.portfolio')}
              </SectionHeading>
              <div className="flex gap-1 rounded-lg bg-muted p-1">
                {PERIOD_OPTIONS.map((p) => (
                  <Button
                    key={p}
                    size="sm"
                    variant={period === p ? 'default' : 'ghost'}
                    className="h-7 px-2.5 text-xs"
                    onClick={() => setPeriod(p)}
                  >
                    {t('dashboard.superAdmin.period.days', { count: p })}
                  </Button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <MetricCard
                label={t('dashboard.superAdmin.stats.totalCompanies')}
                value={data.portfolio.total}
                icon={Building2}
                tone="blue"
                to="/companies"
              />
              <MetricCard
                label={t('dashboard.superAdmin.stats.activeSubscriptions')}
                value={data.portfolio.active}
                icon={TrendingUp}
                tone="green"
                to="/companies?subscriptionStatus=active"
              />
              <MetricCard
                label={t('dashboard.superAdmin.stats.trial')}
                value={data.portfolio.trial}
                icon={FlaskConical}
                tone="amber"
                to="/companies?subscriptionStatus=trial"
              />
              <MetricCard
                label={t('dashboard.superAdmin.stats.unlimited')}
                value={data.portfolio.unlimited}
                icon={InfinityIcon}
                tone="teal"
                to="/companies?expiry=unlimited"
              />
              <MetricCard
                label={t('dashboard.superAdmin.stats.mrr')}
                value={formatMoney(data.portfolio.mrr)}
                icon={Wallet}
                tone="green"
                hint={t('dashboard.superAdmin.hints.mrr')}
              />
              <MetricCard
                label={t('dashboard.superAdmin.stats.paidThisPeriod')}
                value={formatMoney(data.portfolio.paidThisPeriod)}
                icon={Wallet}
                tone="violet"
                sub={t('dashboard.superAdmin.stats.invoiceCount', {
                  count: data.portfolio.invoiceCountThisPeriod,
                })}
                hint={t('dashboard.superAdmin.hints.paidThisPeriod')}
              />
              {/* «Qancha pul xavf ostida» — bugun kimga qo'ng'iroq
                  qilishning eng aniq o'lchovi. */}
              <MetricCard
                label={t('dashboard.superAdmin.stats.mrrAtRisk')}
                value={formatMoney(data.portfolio.mrrAtRisk)}
                icon={AlertTriangle}
                tone={data.portfolio.mrrAtRisk > 0 ? 'red' : 'default'}
                to="/companies?expiry=expiring"
                hint={t('dashboard.superAdmin.hints.mrrAtRisk')}
              />
              <MetricCard
                label={t('dashboard.superAdmin.stats.newThisPeriod')}
                value={data.portfolio.newThisPeriod}
                icon={Sparkles}
                tone="teal"
                sub={t('dashboard.superAdmin.period.days', {
                  count: data.periodDays,
                })}
              />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title={t('dashboard.superAdmin.charts.companiesCreated')}
              subtitle={t('dashboard.superAdmin.period.days', {
                count: data.periodDays,
              })}
              className="lg:col-span-1"
            >
              {createdTrend.some((p) => p.value > 0) ? (
                <TrendChart
                  data={createdTrend}
                  height={200}
                  formatLabel={(s) => formatDate(s)}
                />
              ) : (
                <ChartEmpty label={t('dashboard.superAdmin.charts.empty')} />
              )}
            </ChartCard>
            <ChartCard
              title={t('dashboard.superAdmin.charts.payments')}
              subtitle={t('dashboard.superAdmin.period.days', {
                count: data.periodDays,
              })}
              className="lg:col-span-1"
            >
              {paymentsTrend.some((p) => p.value > 0) ? (
                <TrendChart
                  data={paymentsTrend}
                  height={200}
                  colorVar="var(--c2)"
                  formatValue={(n) => formatMoney(n)}
                  formatLabel={(s) => formatDate(s)}
                />
              ) : (
                <ChartEmpty label={t('dashboard.superAdmin.charts.empty')} />
              )}
            </ChartCard>
            <ChartCard
              title={t('dashboard.superAdmin.charts.distribution')}
              className="lg:col-span-1"
            >
              {donutSlices.length ? (
                <DonutChart
                  slices={donutSlices}
                  centerValue={String(data.portfolio.total)}
                  centerLabel={t('common.fields.total')}
                  legendBelow
                />
              ) : (
                <ChartEmpty label={t('dashboard.superAdmin.charts.empty')} />
              )}
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="overflow-hidden shadow-(--shadow-card)">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>
                  {t('dashboard.superAdmin.worklist.title')}
                </CardTitle>
                <Button asChild size="sm" variant="outline">
                  <Link to="/companies?expiry=expiring">
                    {t('common.actions.viewAll')}
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {data.worklist.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                    {t('dashboard.superAdmin.worklist.empty')}
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableIndexHead />
                        <TableHead>{t('common.fields.company')}</TableHead>
                        <TableHead>
                          {t('dashboard.superAdmin.worklist.reason')}
                        </TableHead>
                        <TableHead>{t('common.fields.status')}</TableHead>
                        <TableHead className="text-right">
                          {t('subscription.fields.monthlyFee')}
                        </TableHead>
                        <TableHead>{t('common.fields.phone')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.worklist.map((row, index) => (
                        <TableRow key={row.companyId}>
                          <TableIndexCell index={index} />
                          <TableCell>
                            <Link
                              to={`/companies/${row.companyId}?tab=subscription`}
                              className="font-medium text-primary hover:underline"
                            >
                              {row.name}
                            </Link>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {t(worklistReasonKey(row.reason))}
                          </TableCell>
                          <TableCell>
                            <StatusBadge
                              status={row.state}
                              labels={subscriptionState}
                            />
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">
                            {row.monthlyFee ? formatMoney(row.monthlyFee) : '—'}
                          </TableCell>
                          <TableCell className="text-sm">
                            {formatPhoneOrDash(
                              row.primaryAdmin?.phone ?? null,
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card className="overflow-hidden shadow-(--shadow-card)">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>
                  {t('dashboard.superAdmin.recentCompanies.title')}
                </CardTitle>
                <Button asChild size="sm" variant="outline">
                  <Link to="/companies">{t('common.actions.viewAll')}</Link>
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableIndexHead />
                      <TableHead>{t('common.fields.company')}</TableHead>
                      <TableHead>{t('common.fields.status')}</TableHead>
                      <TableHead>{t('common.fields.createdAt')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.recentCompanies.map((c, index) => (
                      <TableRow key={c.id}>
                        <TableIndexCell index={index} />
                        <TableCell>
                          <Link
                            to={`/companies/${c.id}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {c.name}
                          </Link>
                          {c.primaryAdmin?.fullName ? (
                            <p className="text-xs text-muted-foreground">
                              {c.primaryAdmin.fullName}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            status={c.state}
                            labels={subscriptionState}
                          />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                          {formatDateTime(c.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-3">
            <SectionHeading>
              {t('dashboard.superAdmin.section.health')}
            </SectionHeading>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label={t('dashboard.superAdmin.health.telegram')}
                value={
                  data.health.telegramBotConfigured
                    ? t('dashboard.superAdmin.health.ok')
                    : t('dashboard.superAdmin.health.missing')
                }
                icon={Bot}
                tone={data.health.telegramBotConfigured ? 'green' : 'amber'}
                to="/settings?tab=platform-bot"
              />
              <MetricCard
                label={t('dashboard.superAdmin.health.ai')}
                value={
                  data.health.aiConfigured
                    ? t('dashboard.superAdmin.health.ok')
                    : t('dashboard.superAdmin.health.missing')
                }
                icon={Sparkles}
                tone={data.health.aiConfigured ? 'green' : 'amber'}
                to="/settings?tab=platform-ai"
              />
              <MetricCard
                label={t('dashboard.superAdmin.health.warnDays')}
                value={t('dashboard.superAdmin.health.daysValue', {
                  count: data.health.warnDays,
                })}
                icon={Clock}
                tone="blue"
                to="/platform/billing?tab=rules"
              />
              <MetricCard
                label={t('dashboard.superAdmin.health.graceDays')}
                value={t('dashboard.superAdmin.health.daysValue', {
                  count: data.health.graceDays,
                })}
                icon={AlertTriangle}
                tone="amber"
                to="/platform/billing?tab=rules"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
