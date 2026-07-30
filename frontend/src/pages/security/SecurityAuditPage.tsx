import { useState, Fragment, type ReactNode, useMemo } from 'react';
import {
  ChevronDown,
  AppWindow,
  Globe,
  KeyRound,
  Laptop,
  Phone,
  Send,
  Shield,
  Smartphone,
  UserRound,
  UserRoundPen,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import type {
  SecurityAuditCategory,
  SecurityAuditEvent,
  SecurityAuditRow,
} from '@/modules/security/types';
import {
  SECURITY_AUDIT_EVENTS,
  SECURITY_AUTH_EVENTS,
  SECURITY_USER_EVENTS,
} from '@/modules/security/types';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  DateRangeFilter,
  DateRangeChips,
  TableIndexHead,
  TableIndexCell,
  AuditDetailLine,
  AuditDetailStack,
  AuditCsvExportButton,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useListFilters } from '@/hooks/useListFilters';
import { cn } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { api } from '@/api';
import type { UserItem } from '@/modules/users';
import { roleToneClass } from '@/lib/role-tone';

const eventTone: Record<SecurityAuditEvent, string> = {
  login_success:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  login_failure:
    'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400',
  password_change:
    'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-400',
  password_reset_request:
    'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
  password_reset_success:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  password_reset_failure:
    'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400',
  user_created:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  user_updated:
    'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-400',
  user_deleted:
    'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400',
  user_password_reset:
    'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-400',
};

type Translate = (key: string, params?: Record<string, string>) => string;

function reasonLabel(reason: unknown, t: Translate): string | null {
  if (typeof reason !== 'string' || !reason) return null;
  const key = `security.audit.reason.${reason}`;
  const label = t(key);
  return label === key ? reason : label;
}

function fieldLabel(key: string, t: Translate): string {
  const i18nKey = `security.audit.fields.${key}`;
  const label = t(i18nKey);
  return label === i18nKey ? key : label;
}

function formatMetaValue(key: string, value: unknown, t: Translate): string {
  if (value == null) return '—';
  if (typeof value === 'boolean') {
    return value ? t('common.status.active') : t('common.status.inactive');
  }
  if (key === 'role' && typeof value === 'string') {
    const roleKey = `roles.${value}`;
    const label = t(roleKey);
    return label === roleKey ? value : label;
  }
  return String(value);
}

function parseDevice(ua: string | null): {
  browser: string | null;
  os: string | null;
  mobile: boolean;
} {
  if (!ua) return { browser: null, os: null, mobile: false };
  const browser = /Edg\/[\d.]+/.test(ua)
    ? 'Edge'
    : /Chrome\/[\d.]+/.test(ua) && !/Edg\//.test(ua)
      ? 'Chrome'
      : /Firefox\/[\d.]+/.test(ua)
        ? 'Firefox'
        : /Safari\/[\d.]+/.test(ua) && !/Chrome\//.test(ua)
          ? 'Safari'
          : null;
  const mobile = /iPhone|iPad|Android|Mobile/.test(ua);
  const os = /iPhone|iPad/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : null;
  return { browser, os, mobile };
}

function buildSummary(row: SecurityAuditRow, t: Translate): {
  phone: string | null;
  target: string | null;
  reason: string | null;
  channel: string | null;
  changes: string | null;
} {
  const changes = row.metadata?.changes;
  const changeKeys =
    changes && typeof changes === 'object'
      ? Object.keys(changes as object)
      : [];

  return {
    phone: row.phoneAttempt ?? null,
    target:
      row.targetUserName && row.targetUserName !== row.actorName
        ? row.targetUserName
        : null,
    reason: reasonLabel(row.metadata?.reason, t),
    channel:
      typeof row.metadata?.channel === 'string' && row.metadata.channel
        ? row.metadata.channel
        : null,
    changes: changeKeys.length
      ? changeKeys.map((k) => fieldLabel(k, t)).join(', ')
      : null,
  };
}

function DetailCell({
  row,
  t,
}: {
  row: SecurityAuditRow;
  t: Translate;
}) {
  const summary = buildSummary(row, t);
  const lines = [
    summary.phone ? (
      <AuditDetailLine key="phone" icon={Phone}>
        <span className="font-medium tabular-nums">{summary.phone}</span>
      </AuditDetailLine>
    ) : null,
    summary.target ? (
      <AuditDetailLine key="target" icon={UserRound}>
        {summary.target}
      </AuditDetailLine>
    ) : null,
    summary.reason ? (
      <AuditDetailLine key="reason" icon={KeyRound} muted>
        {summary.reason}
      </AuditDetailLine>
    ) : null,
    summary.channel ? (
      <AuditDetailLine key="channel" icon={Send} muted>
        <span className="capitalize">{summary.channel}</span>
      </AuditDetailLine>
    ) : null,
    summary.changes ? (
      <AuditDetailLine key="changes" icon={UserRoundPen} muted>
        {summary.changes}
      </AuditDetailLine>
    ) : null,
  ].filter(Boolean);

  return (
    <AuditDetailStack empty={lines.length === 0}>{lines}</AuditDetailStack>
  );
}

function SourceIconLine({
  icon: Icon,
  children,
  mono,
}: {
  icon: typeof Globe;
  children: ReactNode;
  mono?: boolean;
}) {
  return (
    <AuditDetailLine icon={Icon}>
      <span className={cn(mono && 'font-mono tabular-nums')}>{children}</span>
    </AuditDetailLine>
  );
}

function SourceCell({
  ip,
  userAgent,
}: {
  ip: string | null;
  userAgent: string | null;
}) {
  const device = parseDevice(userAgent);
  const DeviceIcon = device.mobile ? Smartphone : Laptop;

  return (
    <AuditDetailStack className="min-w-36">
      <SourceIconLine icon={Globe} mono>
        {ip ?? '—'}
      </SourceIconLine>
      <SourceIconLine icon={AppWindow}>
        {device.browser ?? '—'}
      </SourceIconLine>
      <SourceIconLine icon={DeviceIcon}>
        {device.os ?? '—'}
      </SourceIconLine>
    </AuditDetailStack>
  );
}

type SecurityAuditPageProps = {
  category?: SecurityAuditCategory;
  titleKey?: string;
  descriptionKey?: string;
};

function eventsForCategory(category: SecurityAuditCategory): SecurityAuditEvent[] {
  if (category === 'auth') return SECURITY_AUTH_EVENTS;
  if (category === 'users') return SECURITY_USER_EVENTS;
  return SECURITY_AUDIT_EVENTS;
}

export function SecurityAuditPage({
  category = 'auth',
  titleKey = 'security.audit.title',
  descriptionKey = 'security.audit.description',
}: SecurityAuditPageProps = {}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const eventOptions = eventsForCategory(category);

  const {
    search,
    setSearch,
    filters,
    setFilter,
    setFilters,
    params,
    hasActiveFilters,
    clearAll,
  } = useListFilters({
    event: '',
    actorId: '',
    success: '',
    period: '',
    dateFrom: '',
    dateTo: '',
  });

  const listParams = useMemo(
    () => ({
      ...params,
      ...(category !== 'all' ? { category } : {}),
    }),
    [params, category],
  );

  const { data: usersPage } = useQuery({
    queryKey: ['security', 'audit', 'actors'],
    queryFn: () =>
      api
        .get<{ data: UserItem[] }>('/users', {
          params: { limit: 100, page: 1 },
        })
        .then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  const actorOptions = useMemo(
    () =>
      (usersPage?.data ?? []).map((u) => ({
        value: u.id,
        label: u.fullName,
      })),
    [usersPage],
  );

  const dateRangeValue = {
    period: filters.period,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(titleKey)}
        description={t(descriptionKey)}
        icon={Shield}
        action={
          <AuditCsvExportButton<SecurityAuditRow>
            filename={`xavfsizlik-audit-${category}`}
            title={t(titleKey)}
            url="/audit/security"
            params={listParams}
            from={filters.dateFrom || null}
            to={filters.dateTo || null}
            headers={[
              t('security.audit.colEvent'),
              t('security.audit.colResult'),
              t('security.audit.colActor'),
              t('security.audit.colIp'),
              t('security.audit.colDate'),
            ]}
            mapRow={(row) => ({
              [t('security.audit.colEvent')]: t(
                `security.audit.event.${row.event}`,
              ),
              [t('security.audit.colResult')]: row.success
                ? t('security.audit.result.ok')
                : t('security.audit.result.fail'),
              [t('security.audit.colActor')]: row.actorName ?? '',
              [t('security.audit.colIp')]: row.ipAddress ?? '',
              [t('security.audit.colDate')]: formatDateTime(row.createdAt),
            })}
          />
        }
      />

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('security.audit.searchPlaceholder')}
        dateFilter={
          <DateRangeFilter
            value={dateRangeValue}
            onChange={setFilters}
            label={t('common.dateFilter.byCreated')}
          />
        }
        filters={[
          {
            key: 'actorId',
            label: t('security.audit.colActor'),
            value: filters.actorId,
            options: actorOptions,
            onChange: (value) => setFilter('actorId', value),
          },
          {
            key: 'event',
            label: t('security.audit.colEvent'),
            value: filters.event,
            options: eventOptions.map((event) => ({
              value: event,
              label: t(`security.audit.event.${event}`),
            })),
            onChange: (value) => setFilter('event', value),
          },
          {
            key: 'success',
            label: t('security.audit.colResult'),
            value: filters.success,
            options: [
              { value: 'true', label: t('security.audit.result.ok') },
              { value: 'false', label: t('security.audit.result.fail') },
            ],
            onChange: (value) => setFilter('success', value),
          },
        ]}
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <DateRangeChips value={dateRangeValue} onChange={setFilters} />

      <PaginatedListView<SecurityAuditRow>
        queryKey={['security', 'audit', category, listParams]}
        url="/audit/security"
        params={listParams}
        emptyTitle={t('security.audit.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(rows, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableIndexHead />
                <TableHead>{t('security.audit.colEvent')}</TableHead>
                <TableHead>{t('security.audit.colResult')}</TableHead>
                <TableHead className="min-w-50">
                  {t('security.audit.colDetail')}
                </TableHead>
                <TableHead>{t('security.audit.colActor')}</TableHead>
                <TableHead>{t('security.audit.colSource')}</TableHead>
                <TableHead className="whitespace-nowrap">
                  {t('security.audit.colDate')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => {
                const expanded = expandedId === row.id;
                const hasDetails = Boolean(
                  row.userAgent ||
                    row.targetUserName ||
                    row.phoneAttempt ||
                    row.ipAddress ||
                    (row.metadata && Object.keys(row.metadata).length > 0),
                );

                return (
                  <Fragment key={row.id}>
                    <TableRow
                      className={cn(hasDetails && 'cursor-pointer')}
                      onClick={() => {
                        if (!hasDetails) return;
                        setExpandedId(expanded ? null : row.id);
                      }}
                    >
                      <TableCell className="w-8 px-2">
                        {hasDetails ? (
                          <ChevronDown
                            className={cn(
                              'size-4 text-muted-foreground transition-transform',
                              expanded && 'rotate-180',
                            )}
                          />
                        ) : null}
                      </TableCell>
                      <TableIndexCell index={index} rowOffset={rowOffset} />
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={cn(
                              'inline-flex rounded-md px-2 py-0.5 text-xs font-medium',
                              eventTone[row.event],
                            )}
                          >
                            {t(`security.audit.event.${row.event}`)}
                          </span>
                          {row.metadata?.newDevice === true ? (
                            <Badge variant="warning" className="font-normal">
                              {t('security.audit.newDevice')}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={row.success ? 'success' : 'danger'}>
                          {row.success
                            ? t('security.audit.result.ok')
                            : t('security.audit.result.fail')}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <DetailCell row={row} t={t} />
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="space-y-1">
                          <span className="block font-medium">
                            {row.actorName ?? '—'}
                          </span>
                          {row.actorRole ? (
                            <span
                              className={cn(
                                'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                                roleToneClass(row.actorRole),
                              )}
                            >
                              {roles[row.actorRole] ?? row.actorRole}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <SourceCell
                          ip={row.ipAddress}
                          userAgent={row.userAgent}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDateTime(row.createdAt)}
                      </TableCell>
                    </TableRow>
                    {expanded && hasDetails ? (
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableCell />
                        <TableCell colSpan={7} className="py-3">
                          <SecurityDetailPanel row={row} />
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>
    </div>
  );
}

function DetailField({
  icon: Icon,
  label,
  children,
  className,
}: {
  icon?: typeof Globe;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-md border border-border/60 bg-background px-3 py-2',
        className,
      )}
    >
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {Icon ? <Icon className="size-3.5 shrink-0" /> : null}
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-medium tabular-nums">{children}</dd>
    </div>
  );
}

function SecurityDetailPanel({ row }: { row: SecurityAuditRow }) {
  const { t } = useTranslation();
  const device = parseDevice(row.userAgent);
  const reason = reasonLabel(row.metadata?.reason, t);
  const channel = row.metadata?.channel;
  const DeviceIcon = device.mobile ? Smartphone : Laptop;
  const changes =
    row.metadata?.changes && typeof row.metadata.changes === 'object'
      ? (row.metadata.changes as Record<
          string,
          { from?: unknown; to?: unknown }
        >)
      : null;
  const changeKeys = changes ? Object.keys(changes) : [];

  return (
    <div className="space-y-3 text-sm">
      <div>
        <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('security.audit.colSource')}
        </p>
        <dl className="grid gap-1.5 sm:grid-cols-3">
          <DetailField icon={Globe} label={t('security.audit.colIp')}>
            <span className="font-mono text-xs">{row.ipAddress ?? '—'}</span>
          </DetailField>
          <DetailField icon={AppWindow} label={t('security.audit.browser')}>
            {device.browser ?? '—'}
          </DetailField>
          <DetailField icon={DeviceIcon} label={t('security.audit.device')}>
            {device.os ?? '—'}
          </DetailField>
        </dl>
      </div>

      {(row.phoneAttempt ||
        row.targetUserName ||
        reason ||
        (typeof channel === 'string' && channel)) && (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('security.audit.detailTitle')}
          </p>
          <dl className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {row.phoneAttempt ? (
              <DetailField label={t('security.audit.phone')}>
                {row.phoneAttempt}
              </DetailField>
            ) : null}
            {row.targetUserName ? (
              <DetailField label={t('security.audit.targetUser')}>
                {row.targetUserName}
              </DetailField>
            ) : null}
            {reason ? (
              <DetailField label={t('security.audit.reasonLabel')}>
                {reason}
              </DetailField>
            ) : null}
            {typeof channel === 'string' && channel ? (
              <DetailField label={t('security.audit.channel')}>
                {channel}
              </DetailField>
            ) : null}
          </dl>
        </div>
      )}

      {changeKeys.length > 0 ? (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('security.audit.detailChanges')}
          </p>
          <dl className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {changeKeys.map((key) => {
              const change = changes![key];
              return (
                <DetailField key={key} label={fieldLabel(key, t)}>
                  <span className="font-normal tabular-nums">
                    <span className="text-muted-foreground line-through decoration-muted-foreground/60">
                      {formatMetaValue(key, change.from, t)}
                    </span>
                    <span className="mx-1.5 text-muted-foreground">→</span>
                    <span className="font-medium text-foreground">
                      {formatMetaValue(key, change.to, t)}
                    </span>
                  </span>
                </DetailField>
              );
            })}
          </dl>
        </div>
      ) : null}

      {row.userAgent ? (
        <p className="text-xs text-muted-foreground">
          {t('security.audit.userAgent')}:{' '}
          <span className="break-all font-mono">{row.userAgent}</span>
        </p>
      ) : null}
    </div>
  );
}
