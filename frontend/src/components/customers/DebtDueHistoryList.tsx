import { useCustomerDebtDueHistory } from '@/modules/customers';
import { useTranslation, useFormatDate } from '@/i18n';
import { cn } from '@/lib/utils';

type Props = {
  customerId: string;
  enabled?: boolean;
  className?: string;
};

export function DebtDueHistoryList({
  customerId,
  enabled = true,
  className,
}: Props) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { data: dueHistory = [], isLoading } = useCustomerDebtDueHistory(
    customerId,
    enabled,
  );

  const formatDue = (iso: string | null) =>
    iso ? formatDate(iso) : t('customers.debt.dueCleared');

  const sourceLabel = (source: string | null) => {
    if (source === 'manual') return t('customers.debt.dueSource.manual');
    if (source === 'order_close') return t('customers.debt.dueSource.order_close');
    if (source === 'debt_cleared')
      return t('customers.debt.dueSource.debt_cleared');
    return source ?? '—';
  };

  if (isLoading) {
    return <p className="text-xs text-muted-foreground">{t('common.loading')}</p>;
  }

  if (!dueHistory.length) {
    return (
      <p className="text-xs text-muted-foreground">
        {t('customers.debt.dueHistoryEmpty')}
      </p>
    );
  }

  return (
    <ul className={cn('max-h-48 space-y-2 overflow-y-auto text-sm', className)}>
      {dueHistory.map((row) => (
        <li
          key={row.id}
          className="space-y-0.5 rounded-md border border-border/60 px-2.5 py-2"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0 font-medium text-foreground">
              {formatDue(row.beforeDueAt)}
              {' → '}
              {formatDue(row.afterDueAt)}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatDateTime(row.createdAt)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {[row.actorName || '—', sourceLabel(row.source)].join(' · ')}
          </p>
        </li>
      ))}
    </ul>
  );
}
