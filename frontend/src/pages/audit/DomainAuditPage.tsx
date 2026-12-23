import { useMemo, useState, Fragment } from 'react';
import {
  ArrowLeftRight,
  Building2,
  BookMarked,
  ChevronDown,
  CircleDot,
  Settings2,
  StickyNote,
  Tags,
  UserRound,
  Users,
  Wrench,
} from 'lucide-react';
import type { LucideIcon,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  DateRangeFilter, TableIndexHead,
  TableIndexCell,
  AuditDetailLine,
  AuditDetailStack,
  AuditChangeValue,
  AuditCsvExportButton } from '@/components/common';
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
import {
  buildAuditSummaryLines,
  parseAuditSnapshot,
  readableChange,
  type AuditSummaryLine,
} from '@/pages/finance/audit-snapshot';
import { auditNoteLabel, formatOverviewAuditValue } from '@/pages/company-detail/audit-format';

export type DomainAuditEntityType =
  | 'company'
  | 'service'
  | 'payroll_settings'
  | 'compensation_plan'
  | 'company_rules'
  | 'customer';

export type DomainAuditAction = 'create' | 'update' | 'delete';

export interface DomainAuditRow {
  id: string;
  entityType: DomainAuditEntityType;
  entityId: string;
  action: DomainAuditAction;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  note: string | null;
  snapshot: Record<string, unknown> | null;
  createdAt: string;
}

const SETTINGS_ENTITY_TYPES: DomainAuditEntityType[] = [
  'company',
  'service',
  'payroll_settings',
  'compensation_plan',
  'company_rules',
];

const CUSTOMER_ENTITY_TYPES: DomainAuditEntityType[] = ['customer'];

const ACTIONS: DomainAuditAction[] = ['create', 'update', 'delete'];

const actionTone: Record<DomainAuditAction, string> = {
  create:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-400',
  update: 'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-400',
  delete: 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-400'};

const ENTITY_ICONS: Record<DomainAuditEntityType, LucideIcon> = {
  company: Building2,
  service: Wrench,
  payroll_settings: Settings2,
  compensation_plan: UserRound,
  company_rules: BookMarked,
  customer: Users};

type Props = {
  category: 'settings' | 'customers';
  titleKey: string;
  descriptionKey: string;
  icon?: LucideIcon;
};

function DomainDetailCell({
  lines,
  noteLabel,
  noteText,
}: {
  lines: AuditSummaryLine[];
  noteLabel: string;
  noteText?: string | null;
}) {
  if (lines.length === 0 && !noteText) {
    return <AuditDetailStack empty />;
  }

  return (
    <AuditDetailStack>
      {lines.map((line) => {
        if (line.kind === 'change') {
          return (
            <AuditDetailLine key={line.key} icon={ArrowLeftRight}>
              <span className="text-muted-foreground">{line.label}: </span>
              <AuditChangeValue from={line.from} to={line.to} />
            </AuditDetailLine>
          );
        }
        if (line.kind === 'labeled') {
          return (
            <AuditDetailLine key={line.key} icon={Tags} muted>
              <span>{line.label}: </span>
              <span className="font-medium text-foreground">{line.value}</span>
            </AuditDetailLine>
          );
        }
        return (
          <AuditDetailLine
            key={line.key}
            icon={line.key === 'note' ? StickyNote : CircleDot}
            muted={line.kind === 'message' || line.key === 'note'}
          >
            {line.kind === 'message' || line.kind === 'value'
              ? line.value
              : null}
          </AuditDetailLine>
        );
      })}
      {noteText ? (
        <AuditDetailLine icon={StickyNote} muted>
          {noteLabel}: {noteText}
        </AuditDetailLine>
      ) : null}
    </AuditDetailStack>
  );
}

function DomainDetailPanel({
  view,
  noteText,
  entityId,
  fieldLabel,
  formatValue}: {
  view: ReturnType<typeof parseAuditSnapshot>;
  noteText?: string | null;
  entityId: string;
  fieldLabel: (key: string) => string;
  formatValue: (key: string, value: unknown) => string;
}) {
  const { t } = useTranslation();
  const rows = view.isDiff
    ? view.changes.map((change) => {
        const c = readableChange(change);
        return {
          key: change.key,
          content: c ? (
            <AuditChangeValue from={formatValue(c.key, c.from)} to={formatValue(c.key, c.to)} />
          ) : (
            t('finance.audit.summaryChanged')
          ),
        };
      })
    : Object.entries(view.fields)
        // Ichi o'qilmaydigan obyekt yagona holatda hech narsa aytmaydi.
        .filter(([key, v]) => v != null && v !== '' && readableChange({ key, from: null, to: v }))
        .slice(0, 12)
        .map(([key, value]) => ({
          key,
          content: (
            <span className="font-medium tabular-nums">
              {formatValue(key, value)}
            </span>
          )}));

  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {view.isDiff
          ? t('finance.audit.detailChanges')
          : t('finance.audit.detailSnapshot')}
      </p>
      {rows.length === 0 && !noteText ? (
        <p className="text-muted-foreground">{t('finance.audit.summaryEmpty')}</p>
      ) : (
        <dl className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => (
            <div
              key={row.key}
              className="rounded-md border border-border/60 bg-background px-3 py-2"
            >
              <dt className="text-xs text-muted-foreground">
                {fieldLabel(row.key)}
              </dt>
              <dd className="mt-0.5">{row.content}</dd>
            </div>
          ))}
          {noteText ? (
            <div className="rounded-md border border-border/60 bg-background px-3 py-2 sm:col-span-2">
              <dt className="text-xs text-muted-foreground">
                {t('finance.audit.colNote')}
              </dt>
              <dd className="mt-0.5">{noteText}</dd>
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

export function DomainAuditPage({
  category,
  titleKey,
  descriptionKey,
  icon: Icon = Settings2}: Props) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const entityTypes =
    category === 'customers' ? CUSTOMER_ENTITY_TYPES : SETTINGS_ENTITY_TYPES;

  const {
    search,
    setSearch,
    filters,
    setFilter,
    setFilters,
    params,
    hasActiveFilters,
    clearAll} = useListFilters({
    entityType: '',
    action: '',
    actorId: '',
    period: '',
    dateFrom: '',
    dateTo: ''});

  const listParams = useMemo(
    () => ({ ...params, category }),
    [params, category],
  );

  const { data: usersPage } = useQuery({
    queryKey: ['audit', 'domain', 'actors'],
    queryFn: () =>
      api
        .get<{ data: UserItem[] }>('/users', {
          params: { limit: 100, page: 1 }})
        .then((r) => r.data),
    staleTime: 5 * 60 * 1000});

  const actorOptions = useMemo(
    () =>
      (usersPage?.data ?? []).map((u) => ({
        value: u.id,
        label: u.fullName})),
    [usersPage],
  );

  const dateRangeValue = {
    period: filters.period,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo};

  const fieldLabel = (key: string): string => {
    // `placeAreas.drying`, `washLine.Rotor` — nuqtadan keyingisi bosqich yoki bo'lim nomi.
    if (key.startsWith('placeAreas.')) {
      return `${t('washLines.places')}: ${t(`placeAreas.stages.${key.slice('placeAreas.'.length)}`)}`;
    }
    if (key.startsWith('washLine.')) {
      return `${t('auditHub.domain.fields.washLineId')}: ${key.slice('washLine.'.length)}`;
    }
    const i18nKey = `auditHub.domain.fields.${key}`;
    const label = t(i18nKey);
    if (label !== i18nKey) return label;
    const finKey = `finance.audit.fields.${key}`;
    const finLabel = t(finKey);
    return finLabel === finKey ? key : finLabel;
  };

  const formatValue = (key: string, value: unknown) =>
    formatOverviewAuditValue(key, value, formatDateTime, t, roles);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t(titleKey)}
        description={t(descriptionKey)}
        icon={Icon}
        inline={
          <AuditCsvExportButton<DomainAuditRow>
            filename={`audit-${category}`}
            title={t(titleKey)}
            url="/audit/domain"
            params={listParams}
            from={filters.dateFrom || null}
            to={filters.dateTo || null}
            headers={[
              t('auditHub.domain.colAction'),
              t('auditHub.domain.colEntity'),
              t('auditHub.domain.colActor'),
              t('finance.audit.colNote'),
              t('auditHub.domain.colDate'),
            ]}
            mapRow={(row) => ({
              [t('auditHub.domain.colAction')]: t(
                `auditHub.domain.action.${row.action}`,
              ),
              [t('auditHub.domain.colEntity')]: t(
                `auditHub.domain.entity.${row.entityType}`,
              ),
              [t('auditHub.domain.colActor')]: row.actorName ?? '',
              [t('finance.audit.colNote')]: row.note ?? '',
              [t('auditHub.domain.colDate')]: formatDateTime(row.createdAt)})}
          />
        }
      />

      <PaginatedListView<DomainAuditRow>
        toolbar={
          <ListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('auditHub.domain.searchPlaceholder')}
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
                label: t('auditHub.domain.colActor'),
                value: filters.actorId,
                options: actorOptions,
                onChange: (value) => setFilter('actorId', value)},
              {
                key: 'entityType',
                label: t('auditHub.domain.colEntity'),
                value: filters.entityType,
                options: entityTypes.map((type) => ({
                  value: type,
                  label: t(`auditHub.domain.entity.${type}`)})),
                onChange: (value) => setFilter('entityType', value)},
              {
                key: 'action',
                label: t('auditHub.domain.colAction'),
                value: filters.action,
                options: ACTIONS.map((action) => ({
                  value: action,
                  label: t(`auditHub.domain.action.${action}`)})),
                onChange: (value) => setFilter('action', value)},
            ]}
            onClear={clearAll}
            showClear={hasActiveFilters}
          />
        }
        queryKey={['audit', 'domain', category, listParams]}
        url="/audit/domain"
        params={listParams}
        emptyTitle={t('auditHub.domain.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(rows, { rowOffset }) => (
          <Table phone="cards">
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableIndexHead />
                <TableHead>{t('auditHub.domain.colAction')}</TableHead>
                <TableHead>{t('auditHub.domain.colEntity')}</TableHead>
                <TableHead className="min-w-48">
                  {t('auditHub.domain.colDetail')}
                </TableHead>
                <TableHead>{t('auditHub.domain.colActor')}</TableHead>
                <TableHead className="whitespace-nowrap">
                  {t('auditHub.domain.colDate')}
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
                const noteText = noteLine ? auditNoteLabel(noteLine, t) : null;
                const expanded = expandedId === row.id;
                const hasDetails =
                  view.isDiff
                    ? view.changes.length > 0
                    : Object.keys(view.fields).length > 0 || Boolean(noteText);
                const EntityIcon = ENTITY_ICONS[row.entityType] ?? Tags;
                const roleLabel = row.actorRole
                  ? (roles[row.actorRole] ?? row.actorRole)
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
                          {t(`auditHub.domain.action.${row.action}`)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="muted"
                          className="gap-1 font-normal"
                        >
                          <EntityIcon className="size-3" />
                          {t(`auditHub.domain.entity.${row.entityType}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="min-w-48 max-w-sm">
                        <DomainDetailCell
                          lines={summaryLines}
                          noteText={noteText}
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
                          <DomainDetailPanel
                            view={view}
                            noteText={noteText}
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
