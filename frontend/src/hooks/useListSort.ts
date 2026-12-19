import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

const SORT_BY_PARAM = 'sortBy';
const SORT_ORDER_PARAM = 'sortOrder';

export type SortOrder = 'asc' | 'desc';

export { SORT_BY_PARAM, SORT_ORDER_PARAM };

export interface ListSortOptions {
  defaultSortBy: string;
  defaultSortOrder?: SortOrder;
}

export function useListSort({
  defaultSortBy,
  defaultSortOrder = 'desc',
}: ListSortOptions) {
  const [searchParams, setSearchParams] = useSearchParams();

  const sortBy = searchParams.get(SORT_BY_PARAM) ?? defaultSortBy;
  const sortOrder = (searchParams.get(SORT_ORDER_PARAM) ??
    defaultSortOrder) as SortOrder;

  const toggleSort = useCallback(
    (column: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const hasExplicitSort = prev.has(SORT_BY_PARAM);
          const currentBy = prev.get(SORT_BY_PARAM) ?? defaultSortBy;
          const currentOrder = (prev.get(SORT_ORDER_PARAM) ??
            defaultSortOrder) as SortOrder;

          if (currentBy !== column) {
            next.set(SORT_BY_PARAM, column);
            next.set(SORT_ORDER_PARAM, 'asc');
            return next;
          }

          // Default ustun URL siz holatda — birinchi bosishda tartibni almashtiramiz
          if (
            !hasExplicitSort &&
            column === defaultSortBy &&
            currentOrder === defaultSortOrder
          ) {
            next.set(SORT_BY_PARAM, column);
            next.set(
              SORT_ORDER_PARAM,
              defaultSortOrder === 'asc' ? 'desc' : 'asc',
            );
            return next;
          }

          if (currentOrder === 'asc') {
            next.set(SORT_BY_PARAM, column);
            next.set(SORT_ORDER_PARAM, 'desc');
            return next;
          }

          // desc holatida — default ustun bo'lsa URL ni tozalaymiz, aks holda defaultga qaytamiz
          if (column === defaultSortBy) {
            next.delete(SORT_BY_PARAM);
            next.delete(SORT_ORDER_PARAM);
          } else {
            next.set(SORT_BY_PARAM, defaultSortBy);
            next.set(SORT_ORDER_PARAM, defaultSortOrder);
          }
          return next;
        },
        { replace: true },
      );
    },
    [defaultSortBy, defaultSortOrder, setSearchParams],
  );

  /** Aniq tanlov (telefondagi «Saralash»): odatiysi URL ga yozilmaydi. */
  const setSort = useCallback(
    (column: string, order: SortOrder) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (column === defaultSortBy && order === defaultSortOrder) {
            next.delete(SORT_BY_PARAM);
            next.delete(SORT_ORDER_PARAM);
          } else {
            next.set(SORT_BY_PARAM, column);
            next.set(SORT_ORDER_PARAM, order);
          }
          return next;
        },
        { replace: true },
      );
    },
    [defaultSortBy, defaultSortOrder, setSearchParams],
  );

  const clearSort = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(SORT_BY_PARAM);
        next.delete(SORT_ORDER_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const sortParams = useMemo(
    () => ({
      sortBy,
      sortOrder,
    }),
    [sortBy, sortOrder],
  );

  const isSortActive = useCallback(
    (column: string) => sortBy === column,
    [sortBy],
  );

  return {
    sortBy,
    sortOrder,
    toggleSort,
    setSort,
    clearSort,
    sortParams,
    isSortActive,
  };
}
