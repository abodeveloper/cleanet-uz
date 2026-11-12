import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  DollarSign,
  MessagesSquare,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import {
  EmptyState,
  InfoCallout,
  LoadingState,
  SectionHeader,
  StatCard,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/number-format';
import { useAiAssistantLogStats, useAiUsage } from '@/modules/ai-assistant';
import { usePlatformSettings } from '@/modules/platform-settings';
import { AiAssistantLogsSection } from './AiAssistantLogsSection';

function currentMonth(): string {
  return new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);
}

/** Kichik $ (masalan 0.03 $/1M × kam token) `$0.00` ga yutib ketmasin. */
function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0';
  if (value >= 0.01) return `$${value.toFixed(2)}`;
  const trimmed = value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
  return `$${trimmed}`;
}

type Proximity = 'ok' | 'warn' | 'crit';

function dailyProximity(today: number, limit: number): Proximity {
  if (limit <= 0) return 'ok';
  if (today >= limit) return 'crit';
  if (today >= limit * 0.8) return 'warn';
  return 'ok';
}

function monthlyProximity(
  cost: number,
  limit: number,
  ownKey: boolean,
): Proximity {
  if (ownKey || limit <= 0) return 'ok';
  if (cost >= limit) return 'crit';
  if (cost >= limit * 0.8) return 'warn';
  return 'ok';
}

function LimitBar({
  value,
  limit,
  tone,
}: {
  value: number;
  limit: number;
  tone: Proximity;
}) {
  if (limit <= 0) return null;
  const pct = Math.min(100, Math.round((value / limit) * 100));
  return (
    <div className="mt-1.5 h-1.5 w-full max-w-[7.5rem] overflow-hidden rounded-full bg-muted">
      <div
        className={cn(
          'h-full rounded-full transition-[width]',
          tone === 'crit' && 'bg-destructive',
          tone === 'warn' && 'bg-amber-500',
          tone === 'ok' && 'bg-primary',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/**
 * AI nazorat: limityga yaqinlik + xatolik + so‘nggi jurnal.
 * Platforma sahifalari (to‘lovlar/outbox) bilan bir xil uslub.
 */
export function PlatformAiOversightTab({
  month = currentMonth(),
}: {
  month?: string;
}) {
  const { t } = useTranslation();
  const { data: settings } = usePlatformSettings(true);
  const usage = useAiUsage(month);
  const { data: stats } = useAiAssistantLogStats(true);

  const dailyLimit = settings?.aiDailyCompanyLimit ?? 0;
  const monthlyUsdLimit = settings?.aiMonthlyCompanyUsd ?? 0;

  const costKnown = useMemo(() => {
    if (!settings) return false;
    if (
      settings.aiPriceInputPerM != null ||
      settings.aiPriceOutputPerM != null
    ) {
      return true;
    }
    if (settings.llmProvider !== 'gemini') return true;
    return (usage.data?.rows ?? []).some((r) => r.costUsd > 0);
  }, [settings, usage.data?.rows]);

  const rows = usage.data?.rows ?? [];
  const isCurrentMonth = month === currentMonth();
  const totalQuestions = rows.reduce((s, r) => s + r.questions, 0);
  const totalCost = rows.reduce((s, r) => s + r.costUsd, 0);

  const scored = useMemo(() => {
    return rows.map((r) => {
      const daily = isCurrentMonth
        ? dailyProximity(r.todayQuestions, dailyLimit)
        : 'ok';
      const monthly = monthlyProximity(r.costUsd, monthlyUsdLimit, r.ownKey);
      const worst: Proximity =
        daily === 'crit' || monthly === 'crit'
          ? 'crit'
          : daily === 'warn' || monthly === 'warn'
            ? 'warn'
            : 'ok';
      return { r, daily, monthly, worst };
    });
  }, [rows, dailyLimit, monthlyUsdLimit, isCurrentMonth]);

  const nearCount = scored.filter((s) => s.worst !== 'ok').length;

  const sorted = useMemo(
    () =>
      [...scored].sort((a, b) => {
        const rank = (p: Proximity) =>
          p === 'crit' ? 2 : p === 'warn' ? 1 : 0;
        const diff = rank(b.worst) - rank(a.worst);
        if (diff !== 0) return diff;
        return b.r.questions - a.r.questions;
      }),
    [scored],
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('platformAi.metricQuestions')}
          value={formatNumber(totalQuestions)}
          icon={MessagesSquare}
        />
        <StatCard
          label={t('platformAi.metricCost')}
          value={costKnown ? formatUsd(totalCost) : '—'}
          icon={DollarSign}
          trend={!costKnown ? t('platformAi.costUnknownShort') : undefined}
        />
        <StatCard
          label={t('platformAi.metricFailed')}
          value={stats?.failed ?? 0}
          icon={AlertTriangle}
          trend={
            stats?.failed ? t('platformAi.failedTrend') : undefined
          }
        />
        <StatCard
          label={t('platformAi.metricNear')}
          value={nearCount}
          icon={Sparkles}
          trend={nearCount > 0 ? t('platformAi.nearTrend') : undefined}
        />
      </div>

      {nearCount > 0 && (
        <InfoCallout tone="warning" title={t('platformAi.nearLimitTitle')}>
          {t('platformAi.nearLimitBody', { count: nearCount })}
        </InfoCallout>
      )}

      {!costKnown && (
        <InfoCallout tone="info">{t('platformAi.costUnknown')}</InfoCallout>
      )}

      <Card>
        <SectionHeader
          icon={Building2}
          title={t('platformAi.usageTitle')}
          description={t('platformAi.usageHint')}
        />
        <CardContent className="pt-0">
          {usage.isLoading ? (
            <LoadingState bare />
          ) : sorted.length === 0 ? (
            <EmptyState
              bare
              title={t('settings.platform.aiUsageEmpty')}
              description={t('platformAi.usageEmptyHint')}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/70">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-[12rem]">
                      {t('settings.platform.aiUsageCompany')}
                    </TableHead>
                    {isCurrentMonth && (
                      <TableHead className="min-w-[8rem]">
                        {t('platformAi.colToday')}
                      </TableHead>
                    )}
                    <TableHead className="text-right">
                      {t('settings.platform.aiUsageQuestions')}
                    </TableHead>
                    <TableHead className="text-right">
                      {t('settings.platform.aiUsageCost')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t('platformAi.colStatus')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sorted.map(({ r, daily, worst }) => (
                    <TableRow
                      key={r.companyId}
                      className={cn(
                        worst === 'crit' && 'bg-destructive/[0.03]',
                        worst === 'warn' && 'bg-amber-500/[0.04]',
                      )}
                    >
                      <TableCell>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={cn(
                              'size-2 shrink-0 rounded-full',
                              worst === 'crit' && 'bg-destructive',
                              worst === 'warn' && 'bg-amber-500',
                              worst === 'ok' && 'bg-muted-foreground/30',
                            )}
                            aria-hidden
                          />
                          <div className="min-w-0">
                            <Link
                              to={`/platform/ai?aiLog_companyId=${r.companyId}`}
                              className="block truncate font-medium hover:text-primary"
                            >
                              {r.companyName}
                            </Link>
                            {r.ownKey && (
                              <Badge
                                variant="outline"
                                className="mt-1 h-5 px-1.5 text-[10px] font-medium"
                              >
                                {t('platformAi.ownKey')}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      {isCurrentMonth && (
                        <TableCell>
                          <p className="text-sm tabular-nums">
                            <span className="font-medium">
                              {formatNumber(r.todayQuestions)}
                            </span>
                            {dailyLimit > 0 && (
                              <span className="text-muted-foreground">
                                {' '}
                                / {formatNumber(dailyLimit)}
                              </span>
                            )}
                          </p>
                          <LimitBar
                            value={r.todayQuestions}
                            limit={dailyLimit}
                            tone={daily}
                          />
                        </TableCell>
                      )}
                      <TableCell className="text-right text-sm font-medium tabular-nums">
                        {formatNumber(r.questions)}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">
                        {r.ownKey
                          ? t('platformAi.ownKeyCost')
                          : costKnown
                            ? formatUsd(r.costUsd)
                            : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge
                          variant={
                            worst === 'crit'
                              ? 'danger'
                              : worst === 'warn'
                                ? 'warning'
                                : 'muted'
                          }
                          className="whitespace-nowrap"
                        >
                          {worst === 'crit'
                            ? t('platformAi.statusCrit')
                            : worst === 'warn'
                              ? t('platformAi.statusWarn')
                              : t('platformAi.statusOk')}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <AiAssistantLogsSection />
    </div>
  );
}
