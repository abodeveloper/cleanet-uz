import { TableCell, TableHead } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

export function getTableRowNumber(rowOffset: number, index: number) {
  return rowOffset + index + 1;
}

export function TableIndexHead({ className }: { className?: string }) {
  const { t } = useTranslation();

  return (
    <TableHead
      className={cn(
        'w-12 shrink-0 text-center text-muted-foreground',
        className,
      )}
    >
      {t('common.fields.number')}
    </TableHead>
  );
}

export function TableIndexCell({
  index,
  rowOffset = 0,
  className,
}: {
  index: number;
  rowOffset?: number;
  className?: string;
}) {
  return (
    <TableCell
      className={cn(
        'w-12 shrink-0 text-center text-sm tabular-nums text-muted-foreground',
        className,
      )}
    >
      {getTableRowNumber(rowOffset, index)}
    </TableCell>
  );
}
