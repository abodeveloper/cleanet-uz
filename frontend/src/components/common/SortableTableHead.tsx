import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { TableHead } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { SortOrder } from '@/hooks/useListSort';

interface SortableTableHeadProps {
  label: string;
  column: string;
  sortBy: string;
  sortOrder: SortOrder;
  onSort: (column: string) => void;
  className?: string;
}

export function SortableTableHead({
  label,
  column,
  sortBy,
  sortOrder,
  onSort,
  className,
}: SortableTableHeadProps) {
  const isActive = sortBy === column;
  const Icon = !isActive
    ? ArrowUpDown
    : sortOrder === 'asc'
      ? ArrowUp
      : ArrowDown;

  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          'inline-flex cursor-pointer items-center gap-1.5 transition-colors hover:text-foreground',
          isActive && 'text-foreground',
        )}
      >
        <span>{label}</span>
        <Icon className={cn('size-3.5 shrink-0', !isActive && 'opacity-50')} />
      </button>
    </TableHead>
  );
}
