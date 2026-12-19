import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CreditCard, Inbox, ScrollText } from 'lucide-react';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  DateRangeFilter,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUDIT_ENTITY_TYPES,
  type PlatformAuditRow,
} from '@/modules/platform-audit';
import { useListFilters } from '@/hooks/useListFilters';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { roleToneClass } from '@/lib/role-tone';
import { cn } from '@/lib/utils';
import { CompanyAuditChangeDialog } from '@/pages/company-detail/CompanyAuditChangeDialog';
import {
  auditPreviewLine,
  type OverviewAuditRow,
} from '@/pages/company-detail/audit-format';

const ACTION_TONE: Record<string, string> = {
  create:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-400',
  update: 'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-400',
  delete: 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-400',
};

/**
 * Platforma amallari jurnali.
 *
 * Korxona ichidagi «Nazorat jurnali» tenant bilan chegaralangan, shuning
 * uchun platformaning o'z amallari (korxona ochildi/arxivlandi/o'chirildi,
 * obuna uzaytirildi, rahbar tayinlandi) hech qayerda ko'rinmasdi — yozuv
 * bor edi-yu, uni ochadigan sahifa yo'q edi.
 */
export function PlatformAuditPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();
  const [detailRow, setDetailRow] = useState<OverviewAuditRow | null>(null);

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
    period: '',
    dateFrom: '',
    dateTo: '',
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('platformAudit.title')}
        description={t('platformAudit.description')}
        icon={ScrollText}
        action={
          <Button variant="outline" asChild>
            <Link to="/platform/outbox">
              <Inbox className="size-4" />
              {t('nav.platformOutbox')}
            </Link>
          </Button>
        }
      />

      <PaginatedListView<PlatformAuditRow>
        above={
          <ListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('platformAudit.searchPlaceholder')}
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
                key: 'entityType',
                label: t('auditHub.domain.colEntity'),
                value: filters.entityType,
                options: PLATFORM_AUDIT_ENTITY_TYPES.map((type) => ({
                  value: type,
                  label: t(`auditHub.domain.entity.${type}`),
                })),
                onChange: (value) => setFilter('entityType', value),
              },
              {
                key: 'action',
                label: t('auditHub.domain.colAction'),
                value: filters.action,
                options: PLATFORM_AUDIT_ACTIONS.map((action) => ({
                  value: action,
                  label: t(`auditHub.domain.action.${action}`),
                })),
                onChange: (value) => setFilter('action', value),
              },
            ]}
            onClear={clearAll}
            showClear={hasActiveFilters}
          />
        }
        queryKey={['platform', 'audit', params]}
        url="/platform/audit"
        params={params}
        emptyTitle={t('platformAudit.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(rows, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <TableHead>{t('common.fields.company')}</TableHead>
                <TableHead>{t('auditHub.domain.colAction')}</TableHead>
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
                const auditRow = row as unknown as OverviewAuditRow;
                const preview = auditPreviewLine(
                  auditRow,
                  t,
                  formatDateTime,
                  roles,
                );
                const EntityIcon =
                  row.entityType === 'subscription' ? CreditCard : Building2;

                return (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={() => setDetailRow(auditRow)}
                  >
                    <TableIndexCell index={index} rowOffset={rowOffset} />
                    <TableCell className="max-w-[16rem]">
                      <div className="flex min-w-0 items-center gap-2">
                        <EntityIcon className="size-3.5 shrink-0 text-muted-foreground" />
                        {row.companyExists ? (
                          <Link
                            to={`/companies/${row.entityId}`}
                            className="truncate font-medium text-primary hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {row.companyName ?? row.entityId.slice(0, 8)}
                          </Link>
                        ) : (
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-medium text-muted-foreground">
                              {row.companyName ?? row.entityId.slice(0, 8)}
                            </span>
                            {/* Korxona o'chirilgan — havola berib bo'lmaydi,
                                lekin jurnal yozuvi qoladi. */}
                            <Badge variant="muted" className="font-normal">
                              {t('platformAudit.deleted')}
                            </Badge>
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="muted"
                        className={cn('font-normal', ACTION_TONE[row.action])}
                      >
                        {t(`auditHub.domain.action.${row.action}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      <span className="line-clamp-2">
                        {preview ?? t('companies.overview.auditOpenHint')}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <span className="font-medium">
                        {row.actorName?.trim() ||
                          t('companies.overview.auditUnknownActor')}
                      </span>
                      {row.actorRole ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            'ml-1.5 h-5 px-1.5 text-[10px] font-normal',
                            roleToneClass(row.actorRole),
                          )}
                        >
                          {roles[row.actorRole] ?? row.actorRole}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDateTime(row.createdAt)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>

      <CompanyAuditChangeDialog
        row={detailRow}
        open={detailRow !== null}
        onOpenChange={(open) => {
          if (!open) setDetailRow(null);
        }}
      />
    </div>
  );
}
