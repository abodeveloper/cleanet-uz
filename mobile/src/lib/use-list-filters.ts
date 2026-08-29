import { useCallback, useMemo, useState } from 'react';
import type { DateRangeValue } from '~/components/ui';
import { useDebouncedValue } from './use-debounced-value';

export type SortOrder = 'asc' | 'desc';

export interface ListSortState {
  sortBy: string;
  sortOrder: SortOrder;
  setSort: (column: string) => void;
  setSortOrder: (order: SortOrder) => void;
}

/**
 * Ro'yxat filtrlarining mobil varianti — web'dagi `useListFilters` bilan
 * bir xil `params` shakli (backend shartnomasi bitta), lekin holat URL'da
 * emas, ekran ichida saqlanadi: mobilda manzil qatori yo'q va ekrandan
 * chiqib qaytganda filtr saqlanib qolgani foydalanuvchini chalg'itadi.
 */
export interface ListFiltersState<T extends Record<string, string>> {
  search: string;
  setSearch: (value: string) => void;
  filters: T;
  setFilter: <K extends keyof T>(key: K, value: T[K]) => void;
  setFilters: (patch: Partial<T>) => void;
  dateRange: DateRangeValue;
  setDateRange: (value: DateRangeValue) => void;
  clearAll: () => void;
  hasActiveFilters: boolean;
  /** Backendga yuboriladigan so'rov parametrlari. */
  params: Record<string, string>;
  /** Saralash — faqat `sort` sozlamasi berilganda. */
  sort?: ListSortState;
}

const EMPTY_RANGE: DateRangeValue = { period: '', dateFrom: '', dateTo: '' };

export function useListFilters<T extends Record<string, string>>(
  defaultFilters: T,
  options?: {
    withDateRange?: boolean;
    debounceMs?: number;
    /** Berilsa `params` ga `sortBy`/`sortOrder` qo'shiladi. */
    sort?: { defaultSortBy: string; defaultSortOrder?: SortOrder };
  },
): ListFiltersState<T> {
  const withDateRange = options?.withDateRange ?? false;
  const sortConfig = options?.sort;
  const [search, setSearch] = useState('');
  const [filters, setFiltersState] = useState<T>(defaultFilters);
  const [dateRange, setDateRange] = useState<DateRangeValue>(EMPTY_RANGE);
  const [sortBy, setSortBy] = useState(sortConfig?.defaultSortBy ?? '');
  const [sortOrder, setSortOrder] = useState<SortOrder>(
    sortConfig?.defaultSortOrder ?? 'desc',
  );
  const debouncedSearch = useDebouncedValue(search, options?.debounceMs ?? 400);

  /** Bir xil ustunni qayta tanlash tartibni teskarisiga o'giradi. */
  const setSort = useCallback(
    (column: string) => {
      setSortBy((current) => {
        if (current === column) {
          setSortOrder((order) => (order === 'asc' ? 'desc' : 'asc'));
          return current;
        }
        setSortOrder('asc');
        return column;
      });
    },
    [],
  );

  const setFilter = useCallback(
    <K extends keyof T>(key: K, value: T[K]) => {
      setFiltersState((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const setFilters = useCallback((patch: Partial<T>) => {
    setFiltersState((prev) => ({ ...prev, ...patch }));
  }, []);

  const clearAll = useCallback(() => {
    setSearch('');
    setFiltersState(defaultFilters);
    setDateRange(EMPTY_RANGE);
    setSortBy(sortConfig?.defaultSortBy ?? '');
    setSortOrder(sortConfig?.defaultSortOrder ?? 'desc');
    // `defaultFilters` har renderda yangi obyekt bo'lishi mumkin — shuning
    // uchun uning o'zi emas, imzosi kuzatiladi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Object.keys(defaultFilters).sort().join(',')]);

  const hasActiveFilters = useMemo(() => {
    if (search.trim()) return true;
    if (withDateRange && dateRange.period) return true;
    return Object.values(filters).some((value) => value !== '');
  }, [search, filters, dateRange, withDateRange]);

  const params = useMemo(() => {
    const result: Record<string, string> = {};
    const effectiveSearch = search.trim() === '' ? '' : debouncedSearch.trim();
    if (effectiveSearch) result.search = effectiveSearch;
    for (const [key, value] of Object.entries(filters)) {
      if (value) result[key] = value;
    }
    if (withDateRange && dateRange.period) {
      result.period = dateRange.period;
      if (dateRange.dateFrom) result.dateFrom = dateRange.dateFrom;
      if (dateRange.dateTo) result.dateTo = dateRange.dateTo;
    }
    if (sortConfig && sortBy) {
      result.sortBy = sortBy;
      result.sortOrder = sortOrder;
    }
    return result;
    // `sortConfig` obyekti har renderda yangi bo'lishi mumkin — mavjudligi
    // yetarli, ichidagi qiymatlar boshlang'ich holat sifatida o'qilgan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    debouncedSearch,
    search,
    filters,
    dateRange,
    withDateRange,
    sortBy,
    sortOrder,
  ]);

  return {
    search,
    setSearch,
    filters,
    setFilter,
    setFilters,
    dateRange,
    setDateRange,
    clearAll,
    hasActiveFilters,
    params,
    sort: sortConfig
      ? { sortBy, sortOrder, setSort, setSortOrder }
      : undefined,
  };
}
