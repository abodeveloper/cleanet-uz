import { useMemo } from 'react';
import { Clock, UserRound } from 'lucide-react';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { roleToneClass } from '@/lib/role-tone';
import { cn } from '@/lib/utils';
import { AuditChangeValue } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { parseAuditSnapshot } from '@/pages/finance/audit-snapshot';
import {
  auditNoteLabel,
  fieldLabel,
  formatOverviewAuditValue,
  type OverviewAuditRow,
} from './audit-format';

export function CompanyAuditChangeDialog({
  row,
  open,
  onOpenChange,
}: {
  row: OverviewAuditRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();

  const view = useMemo(
    () => (row ? parseAuditSnapshot(row.snapshot) : null),
    [row],
  );

  const detailRows =
    row && view
      ? view.isDiff
        ? view.changes.map((change) => ({
            key: change.key,
            content: (
              <AuditChangeValue
                from={formatOverviewAuditValue(
                  change.key,
                  change.from,
                  formatDateTime,
                  t,
                  roles,
                )}
                to={formatOverviewAuditValue(
                  change.key,
                  change.to,
                  formatDateTime,
                  t,
                  roles,
                )}
              />
            ),
          }))
        : Object.entries(view.fields)
            .filter(([, value]) => value != null && value !== '')
            .map(([key, value]) => ({
              key,
              content: (
                <span className="break-all font-medium">
                  {formatOverviewAuditValue(key, value, formatDateTime, t, roles)}
                </span>
              ),
            }))
      : [];

  const roleLabel =
    row?.actorRole ? (roles[row.actorRole] ?? row.actorRole) : null;

  return (
    <Dialog open={open && row !== null} onOpenChange={onOpenChange}>
      {row && view ? (
        <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogHeader className="border-b border-border/50 px-5 py-4 text-left sm:text-left">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="muted" className="font-normal">
                {t(`auditHub.domain.entity.${row.entityType}`)}
              </Badge>
              <Badge variant="outline" className="font-normal">
                {t(`auditHub.domain.action.${row.action}`)}
              </Badge>
            </div>
            <DialogTitle className="mt-2 text-base">
              {t('companies.overview.auditDialogTitle')}
            </DialogTitle>
            <DialogDescription>
              {t('companies.overview.auditDialogDescription')}
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4 px-5 py-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-border/45 bg-muted/15 px-3 py-2.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {t('auditHub.domain.colActor')}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-md bg-violet-100 text-violet-600 dark:bg-violet-950/40 dark:text-violet-400">
                    <UserRound className="size-3.5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {row.actorName?.trim() ||
                        t('companies.overview.auditUnknownActor')}
                    </p>
                    {roleLabel ? (
                      <Badge
                        variant="outline"
                        className={cn(
                          'mt-0.5 h-5 px-1.5 text-[10px] font-normal',
                          roleToneClass(row.actorRole),
                        )}
                      >
                        {roleLabel}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-border/45 bg-muted/15 px-3 py-2.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {t('auditHub.domain.colDate')}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-md bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400">
                    <Clock className="size-3.5" strokeWidth={1.75} />
                  </span>
                  <p className="text-sm font-medium tabular-nums">
                    {formatDateTime(row.createdAt)}
                  </p>
                </div>
              </div>
            </div>

            {auditNoteLabel(row.note, t) ? (
              <div className="rounded-lg border border-border/45 bg-background px-3 py-2.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {t('finance.audit.colNote')}
                </p>
                <p className="mt-1 text-sm leading-relaxed">
                  {auditNoteLabel(row.note, t)}
                </p>
              </div>
            ) : null}

            <div>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
                {view.isDiff
                  ? t('finance.audit.detailChanges')
                  : t('finance.audit.detailSnapshot')}
              </p>
              {detailRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t('companies.overview.auditNoDiff')}
                </p>
              ) : (
                <dl className="grid gap-2 sm:grid-cols-2">
                  {detailRows.map((item) => (
                    <div
                      key={item.key}
                      className="rounded-lg border border-border/45 bg-card px-3 py-2.5"
                    >
                      <dt className="text-[11px] text-muted-foreground">
                        {fieldLabel(item.key, t)}
                      </dt>
                      <dd className="mt-1 text-sm leading-snug">{item.content}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </DialogBody>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
