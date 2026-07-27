import { ScrollText } from 'lucide-react';
import {
  useFinancialAudit,
  type FinancialAuditEntityType,
  type FinancialAuditRow,
} from '@/modules/reports';
import { PageHeader, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent } from '@/components/ui/card';
import { useListFilters } from '@/hooks/useListFilters';
import { cn } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';

const ENTITY_TYPES: FinancialAuditEntityType[] = [
  'expense',
  'employee_payment',
  'payroll_adjustment',
  'payment',
];

const actionTone: Record<FinancialAuditRow['action'], string> = {
  create: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  update: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-400',
  delete: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400',
  approve: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  reject: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
  refund: 'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-400',
};

export function FinancialAuditPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { filters, setFilters } = useListFilters({ entityType: '' });
  const entityType = (filters.entityType || undefined) as
    | FinancialAuditEntityType
    | undefined;
  const { data, isLoading } = useFinancialAudit({ entityType, limit: 200 });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('finance.audit.title')}
        description={t('finance.audit.description')}
        icon={ScrollText}
      />

      <div className="flex flex-wrap gap-2">
        <FilterChip
          active={!entityType}
          onClick={() => setFilters({ entityType: '' })}
        >
          {t('finance.audit.filterAll')}
        </FilterChip>
        {ENTITY_TYPES.map((type) => (
          <FilterChip
            key={type}
            active={entityType === type}
            onClick={() => setFilters({ entityType: type })}
          >
            {t(`finance.audit.entity.${type}`)}
          </FilterChip>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState />
          ) : !data || data.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">
              {t('finance.audit.empty')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('finance.audit.colAction')}</TableHead>
                    <TableHead>{t('finance.audit.colEntity')}</TableHead>
                    <TableHead>{t('finance.audit.colActor')}</TableHead>
                    <TableHead>{t('finance.audit.colNote')}</TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t('finance.audit.colDate')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((row) => (
                    <TableRow key={row.id}>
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
                      <TableCell className="text-sm">
                        {row.actorName ?? '—'}
                      </TableCell>
                      <TableCell className="max-w-[320px] text-sm text-muted-foreground">
                        {row.note ?? '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDateTime(row.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-1 text-sm font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-card text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
