import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  LayoutDashboard,
  MessagesSquare,
  Sparkles,
  UserRound,
} from 'lucide-react';
import {
  DateRangeFilter,
  ListToolbar,
  PaginatedListView,
  TableIndexCell,
  TableIndexHead,
} from '@/components/common';
import { ChartCard, ChartEmpty, RankedList } from '@/components/charts';
import { MetricCard, SectionHeading } from '@/pages/dashboard/_components';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api, queryKeys, type PaginatedResponse } from '@/api';
import { useListFilters } from '@/hooks/useListFilters';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatLatencyMs } from '@/lib/format-latency';
import { roleToneClass } from '@/lib/role-tone';
import { cn } from '@/lib/utils';
import type { Company } from '@/modules/companies';
import { usePlatformSettings } from '@/modules/platform-settings';
import {
  useAiAssistantLogStats,
  type AiAssistantLogRow,
} from '@/modules/ai-assistant';

function LogMetaItem({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Building2;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 space-y-0.5">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <div className="text-sm font-medium leading-snug text-foreground">{children}</div>
      </div>
    </div>
  );
}

function AiAssistantLogAnswerDialog({
  log,
  open,
  onOpenChange,
}: {
  log: AiAssistantLogRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();

  if (!log) return null;

  const roleLabel = log.userRole ? (roles[log.userRole] ?? log.userRole) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="space-y-3 border-b border-border px-6 py-4 pr-12">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <DialogTitle>{t('settings.platform.logsAnswerDialogTitle')}</DialogTitle>
              <DialogDescription>
                {t('settings.platform.logsAnswerDialogHint')}
              </DialogDescription>
            </div>
            <Badge variant={log.success ? 'success' : 'danger'} className="shrink-0">
              {log.success
                ? t('settings.platform.logsStatusOk')
                : t('settings.platform.logsStatusFailed')}
            </Badge>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-5 py-5">
          <section className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('settings.platform.logsColMessage')}
            </p>
            <div className="rounded-xl border border-border/70 bg-muted/30 px-4 py-3.5 text-sm leading-relaxed text-foreground">
              {log.message}
            </div>
          </section>

          <section className="grid gap-2 sm:grid-cols-2">
            {log.companyName ? (
              <LogMetaItem icon={Building2} label={t('common.fields.company')}>
                {log.companyId ? (
                  <Link
                    to={`/companies/${log.companyId}`}
                    className="hover:text-primary"
                    onClick={() => onOpenChange(false)}
                  >
                    {log.companyName}
                  </Link>
                ) : (
                  log.companyName
                )}
              </LogMetaItem>
            ) : null}
            {log.userName ? (
              <LogMetaItem icon={UserRound} label={t('settings.platform.logsColUser')}>
                {log.userName}
              </LogMetaItem>
            ) : null}
            {log.pagePath ? (
              <LogMetaItem icon={LayoutDashboard} label={t('settings.platform.logsColPage')}>
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-normal">
                  {log.pagePath}
                </code>
              </LogMetaItem>
            ) : null}
            <LogMetaItem icon={Clock} label={t('common.fields.createdAt')}>
              <span className="font-normal tabular-nums text-muted-foreground">
                {formatDateTime(log.createdAt)}
              </span>
            </LogMetaItem>
            {roleLabel ? (
              <LogMetaItem icon={Sparkles} label={t('settings.platform.logsColRole')}>
                <Badge
                  variant="outline"
                  className={cn('font-normal', roleToneClass(log.userRole))}
                >
                  {roleLabel}
                </Badge>
              </LogMetaItem>
            ) : null}
            {log.model ? (
              <LogMetaItem icon={Cpu} label={t('settings.platform.logsColModel')}>
                <span className="truncate font-normal text-muted-foreground">{log.model}</span>
              </LogMetaItem>
            ) : null}
            {log.latencyMs != null ? (
              <LogMetaItem icon={Gauge} label={t('settings.platform.logsColLatency')}>
                <span className="font-normal tabular-nums text-muted-foreground">
                  {formatLatencyMs(log.latencyMs)}
                </span>
              </LogMetaItem>
            ) : null}
          </section>

          <section className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('settings.platform.logsAnswerSection')}
            </p>
            {!log.success && log.errorMessage ? (
              <div className="flex gap-3 rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                <p className="text-sm leading-relaxed text-destructive">{log.errorMessage}</p>
              </div>
            ) : null}
            {log.answerHidden ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm italic text-muted-foreground">
                {t('settings.platform.logsAnswerHidden')}
              </p>
            ) : log.answer ? (
              <div className="max-h-[min(40vh,20rem)] overflow-y-auto rounded-xl border border-border/70 bg-card px-4 py-3.5">
                <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                  {log.answer}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">—</p>
            )}
          </section>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

/** AI savollar jurnali: metrikalar, taqsimot va so'nggi savollar. */
export function AiAssistantLogsSection() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();
  const { data: settings } = usePlatformSettings(true);
  const { data: stats } = useAiAssistantLogStats(true);
  const [selectedLog, setSelectedLog] = useState<AiAssistantLogRow | null>(null);

  const {
    search,
    setSearch,
    filters,
    setFilter,
    setFilters,
    params,
    hasActiveFilters,
    clearAll,
  } = useListFilters(
    {
      companyId: '',
      period: '',
      dateFrom: '',
      dateTo: '',
    },
    300,
    undefined,
    { keyPrefix: 'aiLog_', searchParam: 'aiLog_search' },
  );

  const { data: companiesPage } = useQuery({
    queryKey: queryKeys.companies.list(1, { limit: 100, archived: 'all' }),
    queryFn: () =>
      api
        .get<PaginatedResponse<Company>>('/companies', {
          params: { page: 1, limit: 100, archived: 'all' },
        })
        .then((r) => r.data),
  });

  const companyOptions = useMemo(
    () =>
      (companiesPage?.data ?? [])
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'uz'))
        .map((company) => ({
          value: company.id,
          label: company.name,
        })),
    [companiesPage?.data],
  );

  const topItems = (stats?.topMessages ?? []).map((row) => ({
    label: row.message,
    value: row.count,
  }));
  const pageItems = (stats?.byPage ?? []).map((row) => ({
    label: row.pagePath,
    value: row.count,
  }));

  const retentionDays = settings?.aiAssistantLogRetentionDays ?? 7;
  const retentionNote =
    retentionDays === 0
      ? t('settings.platform.logsRetentionUnlimited')
      : t('settings.platform.logsRetentionNote', { days: retentionDays });

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <SectionHeading>{t('settings.platform.logsTitle')}</SectionHeading>
        <p className="text-xs text-muted-foreground">
          {t('settings.platform.logsHint')} {retentionNote}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label={t('settings.platform.logsTotal')}
          value={stats?.total ?? 0}
          icon={MessagesSquare}
          tone="blue"
        />
        <MetricCard
          label={t('settings.platform.logsFailed')}
          value={stats?.failed ?? 0}
          icon={AlertTriangle}
          tone={stats?.failed ? 'red' : 'default'}
        />
        <MetricCard
          label={t('settings.platform.logsSuccessRate')}
          value={`${stats?.successRate ?? 100}%`}
          icon={CheckCircle2}
          tone="green"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t('settings.platform.logsTop')}
          subtitle={t('settings.platform.logsTopHint')}
        >
          {topItems.length ? (
            <RankedList items={topItems} maxRows={6} />
          ) : (
            <ChartEmpty label={t('settings.platform.logsEmpty')} />
          )}
        </ChartCard>

        <ChartCard
          title={t('settings.platform.logsByPage')}
          subtitle={t('settings.platform.logsByPageHint')}
        >
          {pageItems.length ? (
            <RankedList items={pageItems} maxRows={6} />
          ) : (
            <ChartEmpty label={t('settings.platform.logsEmpty')} />
          )}
        </ChartCard>
      </div>

      <div className="space-y-4">
        <SectionHeading>{t('settings.platform.logsRecent')}</SectionHeading>

        <ListToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={t('settings.platform.logsSearchPlaceholder')}
          dateFilter={
            <DateRangeFilter
              value={{
                period: filters.period,
                dateFrom: filters.dateFrom,
                dateTo: filters.dateTo,
              }}
              onChange={setFilters}
              label={t('common.dateFilter.byCreated')}
            />
          }
          filters={[
            {
              key: 'companyId',
              label: t('common.fields.company'),
              value: filters.companyId,
              options: companyOptions,
              onChange: (value) => setFilter('companyId', value),
            },
          ]}
          onClear={clearAll}
          showClear={hasActiveFilters}
        />

        <PaginatedListView<AiAssistantLogRow>
          queryKey={['ai-assistant', 'logs', params]}
          url="/ai/assistant/logs"
          params={params}
          emptyTitle={t('settings.platform.logsEmpty')}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearAll}
        >
          {(logs, { rowOffset }) => (
            <Table className="w-max min-w-full">
              <TableHeader>
                <TableRow>
                  <TableIndexHead />
                  <TableHead className="min-w-[220px]">
                    {t('settings.platform.logsColMessage')}
                  </TableHead>
                  <TableHead className="min-w-40 whitespace-nowrap">
                    {t('common.fields.company')}
                  </TableHead>
                  <TableHead className="min-w-36 whitespace-nowrap">
                    {t('settings.platform.logsColUser')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    {t('settings.platform.logsColPage')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    {t('common.fields.createdAt')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    {t('settings.platform.logsColRole')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    {t('settings.platform.logsColModel')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap text-right">
                    {t('settings.platform.logsColLatency')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    {t('settings.platform.logsColStatus')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap">
                    {t('settings.platform.logsColAnswer')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log, index) => (
                  <TableRow key={log.id}>
                    <TableIndexCell index={index} rowOffset={rowOffset} />
                    <TableCell className="max-w-[320px]">
                      <p
                        className="line-clamp-2 text-sm font-medium leading-snug"
                        title={log.message}
                      >
                        {log.message}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {log.companyId && log.companyName ? (
                        <Link
                          to={`/companies/${log.companyId}`}
                          className="text-sm font-medium hover:text-primary"
                        >
                          {log.companyName}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm font-medium">
                      {log.userName ?? '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {log.pagePath ? (
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                          {log.pagePath}
                        </code>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDateTime(log.createdAt)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {log.userRole ? (roles[log.userRole] ?? log.userRole) : '—'}
                    </TableCell>
                    <TableCell className="max-w-[140px] truncate text-sm text-muted-foreground">
                      {log.model ?? '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-sm tabular-nums text-muted-foreground">
                      {formatLatencyMs(log.latencyMs) ?? '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={log.success ? 'success' : 'danger'}>
                        {log.success
                          ? t('settings.platform.logsStatusOk')
                          : t('settings.platform.logsStatusFailed')}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {log.answerHidden ? (
                        <span
                          className="text-xs italic text-muted-foreground"
                          title={t('settings.platform.logsAnswerHidden')}
                        >
                          —
                        </span>
                      ) : log.answer || log.errorMessage ? (
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          className="h-auto px-0 text-xs"
                          onClick={() => setSelectedLog(log)}
                        >
                          {log.success
                            ? t('settings.platform.logsAnswer')
                            : t('settings.platform.logsStatusFailed')}
                        </Button>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </PaginatedListView>
      </div>

      <AiAssistantLogAnswerDialog
        log={selectedLog}
        open={selectedLog != null}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      />
    </section>
  );
}
