import { useState, Fragment, useMemo } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  ChevronDown,
  CircleDot,
  ScrollText,
  StickyNote,
  Tags,
  UserRound,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import type {
  FinancialAuditEntityType,
  FinancialAuditRow,
} from '@/modules/reports';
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
  AuditChangeValue,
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
import { roleToneClass } from '@/lib/role-tone';
import { api } from '@/api';
import type { UserItem } from '@/modules/users';
import {
  buildAuditSummaryLines,
  formatAuditValue,
  parseAuditSnapshot,
  type AuditSummaryLine,
} from './audit-snapshot';

const ENTITY_TYPES: FinancialAuditEntityType[] = [
  'expense',
  'employee_payment',
  'payroll_adjustment',
  'payment',
];

const ACTIONS: FinancialAuditRow['action'][] = [
  'create',
  'update',
  'delete',
  'approve',
  'reject',
  'refund',
];

const actionTone: Record<FinancialAuditRow['action'], string> = {
  create: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  update: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-400',
  delete: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400',
  approve: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  reject: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
  refund: 'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-400',
};

const SNAPSHOT_FIELD_KEYS = [
  'amount',
  'refundAmount',
  'category',
  'type',
  'status',
  'paidBy',
  'paymentMethod',
  'spentAt',
  'paidAt',
  'recordedAt',
  'note',
  'partial',
] as const;

const FIELD_ICONS: Record<string, LucideIcon> = {
  amount: Banknote,
  refundAmount: Banknote,
  category: Tags,
  type: Tags,
  status: CircleDot,
  paidBy: UserRound,
  paymentMethod: Wallet,
  note: StickyNote,
  empty: ScrollText,
};

function financeLineIcon(key: string): LucideIcon {
  return FIELD_ICONS[key] ?? ArrowLeftRight;
}

function FinanceDetailCell({
  lines,
  note,
  noteLabel,
}: {
  lines: AuditSummaryLine[];
  note?: string;
  noteLabel: string;
}) {
  const hasLines = lines.length > 0;
  const showNote =
    Boolean(note) && !lines.some((l) => l.key === 'note' && l.kind !== 'change');

  if (!hasLines && !note) {
    return <AuditDetailStack empty />;
  }

  return (
    <AuditDetailStack>
      {lines.map((line) => {
        const Icon = financeLineIcon(line.key);
        if (line.kind === 'change') {
          return (
            <AuditDetailLine key={line.key} icon={Icon}>
              <span className="text-muted-foreground">{line.label}: </span>
              <AuditChangeValue from={line.from} to={line.to} />
            </AuditDetailLine>
          );
        }
        if (line.kind === 'labeled') {
          return (
            <AuditDetailLine key={line.key} icon={Icon} muted>
              <span>{line.label}: </span>
              <span className="font-medium text-foreground">{line.value}</span>
            </AuditDetailLine>
          );
        }
        if (line.key === 'amount' || line.key === 'refundAmount') {
          return (
            <AuditDetailLine key={line.key} icon={Icon}>
              <span className="font-medium tabular-nums">{line.value}</span>
            </AuditDetailLine>
          );
        }
        return (
          <AuditDetailLine
            key={line.key}
            icon={Icon}
            muted={line.kind === 'message' || line.key === 'note'}
          >
            {line.kind === 'message' || line.kind === 'value'
              ? line.value
              : null}
          </AuditDetailLine>
        );
      })}
      {showNote && note ? (
        <AuditDetailLine icon={StickyNote} muted>
          {noteLabel}: {note}
        </AuditDetailLine>
      ) : null}
    </AuditDetailStack>
  );
}

export function FinancialAuditPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { expenseCategories, expenseStatus, paymentMethods } = useLabels();
  const [expandedId, setExpandedId] = useState<string | null>(null);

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
    entityType: '',
    action: '',
    actorId: '',
    period: '',
    dateFrom: '',
    dateTo: '',
  });

  const { data: usersPage } = useQuery({
    queryKey: ['finance', 'audit', 'actors'],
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

  const fieldLabel = (key: string) => {
    const i18nKey = `finance.audit.fields.${key}`;
    const label = t(i18nKey);
    return label === i18nKey ? key : label;
  };

  const formatValue = (key: string, value: unknown) =>
    formatAuditValue(key, value, {
      category: (v) =>
        expenseCategories.find((c) => c.value === v)?.label ?? v,
      status: (v) => expenseStatus[v] ?? v,
      paidBy: (v) => t(`expenses.paidBy.${v}` as 'expenses.paidBy.company_cash'),
      paymentMethod: (v) =>
        paymentMethods.find((m) => m.value === v)?.label ?? v,
      paymentType: (v) => {
        const key = `payroll.accounts.${v}` as 'payroll.accounts.advance';
        const label = t(key);
        return label === key ? v : label;
      },
      adjustmentType: (v) => {
        const key = `payroll.accounts.${v}` as 'payroll.accounts.bonus';
        const label = t(key);
        return label === key ? v : label;
      },
      formatDateTime,
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('finance.audit.title')}
        description={t('finance.audit.description')}
        icon={ScrollText}
        action={
          <AuditCsvExportButton<FinancialAuditRow>
            filename="moliya-audit"
            title={t('finance.audit.title')}
            url="/reports/finance/audit"
            params={params}
            from={filters.dateFrom || null}
            to={filters.dateTo || null}
            headers={[
              t('finance.audit.colAction'),
              t('finance.audit.colEntity'),
              t('finance.audit.colActor'),
              t('finance.audit.colNote'),
              t('finance.audit.colDate'),
            ]}
            mapRow={(row) => ({
              [t('finance.audit.colAction')]: t(
                `finance.audit.action.${row.action}`,
              ),
              [t('finance.audit.colEntity')]: t(
                `finance.audit.entity.${row.entityType}`,
              ),
              [t('finance.audit.colActor')]: row.actorName ?? '',
              [t('finance.audit.colNote')]: row.note ?? '',
              [t('finance.audit.colDate')]: formatDateTime(row.createdAt),
            })}
          />
        }
      />

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('finance.audit.searchPlaceholder')}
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
            label: t('finance.audit.colActor'),
            value: filters.actorId,
            options: actorOptions,
            onChange: (value) => setFilter('actorId', value),
          },
          {
            key: 'entityType',
            label: t('finance.audit.colEntity'),
            value: filters.entityType,
            options: ENTITY_TYPES.map((type) => ({
              value: type,
              label: t(`finance.audit.entity.${type}`),
            })),
            onChange: (value) => setFilter('entityType', value),
          },
          {
            key: 'action',
            label: t('finance.audit.colAction'),
            value: filters.action,
            options: ACTIONS.map((action) => ({
              value: action,
              label: t(`finance.audit.action.${action}`),
            })),
            onChange: (value) => setFilter('action', value),
          },
        ]}
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <DateRangeChips value={dateRangeValue} onChange={setFilters} />

      <PaginatedListView<FinancialAuditRow>
        queryKey={['reports', 'finance', 'audit', params]}
        url="/reports/finance/audit"
        params={params}
        emptyTitle={t('finance.audit.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(rows, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableIndexHead />
                <TableHead>{t('finance.audit.colAction')}</TableHead>
                <TableHead>{t('finance.audit.colEntity')}</TableHead>
                <TableHead>{t('finance.audit.colDetail')}</TableHead>
                <TableHead>{t('finance.audit.colActor')}</TableHead>
                <TableHead className="whitespace-nowrap">
                  {t('finance.audit.colDate')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => {
                const view = parseAuditSnapshot(row.snapshot);
                const summaryLines = buildAuditSummaryLines(
                  view,
                  formatValue,
                  fieldLabel,
                  t,
                );
                const noteLine = row.note?.trim();
                const expanded = expandedId === row.id;
                const hasDetails =
                  view.isDiff
                    ? view.changes.length > 0
                    : Object.keys(view.fields).length > 0 || Boolean(noteLine);
                const roleLabel = row.actorRole
                  ? t(`roles.${row.actorRole}` as 'roles.company_admin')
                  : null;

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
                        <span
                          className={cn(
                            'inline-flex rounded-md px-2 py-0.5 text-xs font-medium',
                            actionTone[row.action],
                          )}
                        >
                          {t(`finance.audit.action.${row.action}`)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="muted">
                          {t(`finance.audit.entity.${row.entityType}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="min-w-48 max-w-sm">
                        <FinanceDetailCell
                          lines={summaryLines}
                          note={noteLine}
                          noteLabel={t('finance.audit.colNote')}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <div className="text-sm font-medium">
                            {row.actorName ?? '—'}
                          </div>
                          {roleLabel ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                'font-normal',
                                roleToneClass(row.actorRole),
                              )}
                            >
                              {roleLabel}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDateTime(row.createdAt)}
                      </TableCell>
                    </TableRow>
                    {expanded && hasDetails ? (
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableCell />
                        <TableCell colSpan={6} className="py-3">
                          <AuditDetailPanel
                            view={view}
                            note={noteLine}
                            entityId={row.entityId}
                            fieldLabel={fieldLabel}
                            formatValue={formatValue}
                          />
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

function AuditDetailPanel({
  view,
  note,
  entityId,
  fieldLabel,
  formatValue,
}: {
  view: ReturnType<typeof parseAuditSnapshot>;
  note?: string;
  entityId: string;
  fieldLabel: (key: string) => string;
  formatValue: (key: string, value: unknown) => string;
}) {
  const { t } = useTranslation();

  const rows = view.isDiff
    ? view.changes.map((c) => ({
        key: c.key,
        content: (
          <span className="tabular-nums">
            <span className="text-muted-foreground line-through decoration-muted-foreground/60">
              {formatValue(c.key, c.from)}
            </span>
            <span className="mx-1.5 text-muted-foreground">→</span>
            <span className="font-medium text-foreground">
              {formatValue(c.key, c.to)}
            </span>
          </span>
        ),
      }))
    : SNAPSHOT_FIELD_KEYS.filter((key) => view.fields[key] != null && view.fields[key] !== '')
        .map((key) => ({
          key,
          content: (
            <span className="tabular-nums font-medium">
              {formatValue(key, view.fields[key])}
            </span>
          ),
        }));

  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {view.isDiff
          ? t('finance.audit.detailChanges')
          : t('finance.audit.detailSnapshot')}
      </p>
      {rows.length === 0 && !note ? (
        <p className="text-muted-foreground">{t('finance.audit.summaryEmpty')}</p>
      ) : (
        <dl className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => (
            <div
              key={row.key}
              className="rounded-md border border-border/60 bg-background px-3 py-2"
            >
              <dt className="text-xs text-muted-foreground">{fieldLabel(row.key)}</dt>
              <dd className="mt-0.5">{row.content}</dd>
            </div>
          ))}
          {note ? (
            <div className="rounded-md border border-border/60 bg-background px-3 py-2 sm:col-span-2">
              <dt className="text-xs text-muted-foreground">
                {t('finance.audit.colNote')}
              </dt>
              <dd className="mt-0.5">{note}</dd>
            </div>
          ) : null}
        </dl>
      )}
      <p className="text-xs text-muted-foreground">
        {t('finance.audit.entityId')}:{' '}
        <span className="font-mono">{entityId.slice(0, 8)}…</span>
      </p>
    </div>
  );
}
