import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

export type SortDirection = 'ASC' | 'DESC';

export function resolveSortDirection(order?: string): SortDirection {
  return order?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
}

export function applyListSort(
  qb: SelectQueryBuilder<ObjectLiteral>,
  sortBy: string | undefined,
  sortOrder: string | undefined,
  allowedColumns: Record<string, string>,
  defaults: { column: string; direction: SortDirection },
) {
  const column =
    sortBy && allowedColumns[sortBy] ? allowedColumns[sortBy] : defaults.column;
  const direction =
    sortBy && allowedColumns[sortBy]
      ? resolveSortDirection(sortOrder)
      : defaults.direction;

  qb.orderBy(column, direction);
}
