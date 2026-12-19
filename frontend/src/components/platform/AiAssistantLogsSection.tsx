import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  Clock,
  MessagesSquare,
  ThumbsDown,
  ThumbsUp,
  UserRound,
} from 'lucide-react';
import { AssistantMessageBody } from '@/components/ai/AssistantMessageBody';
import {
  DateRangeFilter,
  ListToolbar,
  PaginatedListView,
  TableIndexCell,
  TableIndexHead,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import type { Company } from '@/modules/companies';
import { usePlatformSettings } from '@/modules/platform-settings';
import { type AiAssistantLogRow } from '@/modules/ai-assistant';
import { cn } from '@/lib/utils';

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
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader
          className={cn(
            'space-y-4 border-b border-border/70 bg-gradient-to-br from-muted/50 via-card to-card',
            'py-5 text-left',
          )}
        >
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
              <MessagesSquare className="size-5" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle>
                  {t('settings.platform.logsAnswerDialogTitle')}
                </DialogTitle>
                <Badge
                  variant={log.success ? 'success' : 'danger'}
                  className="shrink-0"
                >
                  {log.success
                    ? t('settings.platform.logsStatusOk')
                    : t('settings.platform.logsStatusFailed')}
                </Badge>
              </div>
              <DialogDescription>
                {t('settings.platform.logsAnswerDialogHint')}
              </DialogDescription>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl bg-background/80 px-3 py-2.5 ring-1 ring-border/60">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <Building2 className="size-3" />
                {t('common.fields.company')}
              </p>
              <p className="mt-1 truncate text-sm font-medium">
                {log.companyId && log.companyName ? (
                  <Link
                    to={`/companies/${log.companyId}`}
                    className="hover:text-primary"
                  >
                    {log.companyName}
                  </Link>
                ) : (
                  (log.companyName ?? '—')
                )}
              </p>
            </div>
            <div className="rounded-xl bg-background/80 px-3 py-2.5 ring-1 ring-border/60">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <UserRound className="size-3" />
                {t('settings.platform.logsColUser')}
              </p>
              <p className="mt-1 truncate text-sm font-medium">
                {log.userName ?? '—'}
                {roleLabel ? (
                  <span className="font-normal text-muted-foreground">
                    {' '}
                    · {roleLabel}
                  </span>
                ) : null}
              </p>
            </div>
            <div className="rounded-xl bg-background/80 px-3 py-2.5 ring-1 ring-border/60">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <Clock className="size-3" />
                {t('common.fields.createdAt')}
              </p>
              <p className="mt-1 truncate text-sm font-medium tabular-nums">
                {formatDateTime(log.createdAt)}
              </p>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-5 py-5">
          <section className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">
              {t('settings.platform.logsColMessage')}
            </p>
            <p
              className={cn(
                'rounded-xl border-l-2 border-primary/40 bg-muted/40 px-4 py-3',
                'text-sm leading-relaxed text-foreground',
              )}
            >
              {log.message}
            </p>
          </section>

          {log.feedback != null && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('platformAi.logsRating')}
              </p>
              <FeedbackMark log={log} />
            </div>
          )}
          {log.errorMessage ? (
            <section className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                {t('settings.platform.logsStatusFailed')}
              </p>
              <p className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm leading-relaxed text-destructive">
                {log.errorMessage}
              </p>
            </section>
          ) : log.answerHidden ? (
            <p className="rounded-xl border border-dashed border-border/80 px-4 py-6 text-center text-sm text-muted-foreground">
              {t('settings.platform.logsAnswerHidden')}
            </p>
          ) : log.answer ? (
            <section className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                {t('settings.platform.logsAnswerSection')}
              </p>
              <div className="max-h-[min(24rem,50vh)] overflow-y-auto rounded-xl border border-border/70 bg-card px-4 py-3.5">
                <AssistantMessageBody text={log.answer} />
              </div>
            </section>
          ) : null}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

/**
 * So‘nggi AI savollar — ixcham jadval (debug ustunlarisiz).
 * Reytinglar bu yerda yo‘q: nazorat uchun shovqin.
 */
/** Xodim bahosi: 👎 va uning izohi — sifatni yaxshilash navbati. */
function FeedbackMark({ log }: { log: AiAssistantLogRow }) {
  const { t } = useTranslation();
  if (log.feedback == null) {
    return <span className="text-sm text-muted-foreground">—</span>;
  }
  const down = log.feedback === -1;
  const Icon = down ? ThumbsDown : ThumbsUp;
  return (
    <div className="min-w-0">
      <span
        className={cn(
          'inline-flex items-center gap-1.5 text-sm font-medium',
          down ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        {down ? t('platformAi.ratingDown') : t('platformAi.ratingUp')}
      </span>
      {down && log.feedbackNote && (
        <p
          className="mt-0.5 line-clamp-2 text-xs text-muted-foreground"
          title={log.feedbackNote}
        >
          {log.feedbackNote}
        </p>
      )}
    </div>
  );
}

export function AiAssistantLogsSection() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data: settings } = usePlatformSettings(true);
  const [selectedLog, setSelectedLog] = useState<AiAssistantLogRow | null>(
    null,
  );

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
      rating: '',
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

  const retentionDays = settings?.aiAssistantLogRetentionDays ?? 7;
  const retentionNote =
    retentionDays === 0
      ? t('settings.platform.logsRetentionUnlimited')
      : t('settings.platform.logsRetentionNote', { days: retentionDays });

  return (
    <section className="space-y-4">
      <Card className="border-border/70 bg-gradient-to-br from-card to-muted/20 shadow-[var(--shadow-card)]">
        <CardContent className="flex items-start gap-3 p-4 sm:p-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <MessagesSquare className="size-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 className="text-base font-semibold tracking-tight">
              {t('settings.platform.logsRecent')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('platformAi.logsHint')}
              {retentionNote}
            </p>
          </div>
        </CardContent>
      </Card>

      <PaginatedListView<AiAssistantLogRow>
        toolbar={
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
              {
                key: 'rating',
                label: t('platformAi.logsRating'),
                value: filters.rating,
                options: [
                  { value: 'down', label: t('platformAi.ratingDown') },
                  { value: 'up', label: t('platformAi.ratingUp') },
                  { value: 'failed', label: t('settings.platform.logsStatusFailed') },
                ],
                onChange: (value) => setFilter('rating', value),
              },
            ]}
            onClear={clearAll}
            showClear={hasActiveFilters}
          />
        }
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
                  {t('common.fields.createdAt')}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t('settings.platform.logsColStatus')}
                </TableHead>
                <TableHead className="min-w-28">
                  {t('platformAi.logsRating')}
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
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(log.createdAt)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant={log.success ? 'success' : 'danger'}>
                      {log.success
                        ? t('settings.platform.logsStatusOk')
                        : t('settings.platform.logsStatusFailed')}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-[240px]">
                    <FeedbackMark log={log} />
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
