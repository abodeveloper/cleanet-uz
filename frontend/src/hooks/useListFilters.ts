import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebouncedValue } from './useDebouncedValue';
import { useListSort, SORT_BY_PARAM, SORT_ORDER_PARAM, type ListSortOptions } from './useListSort';

const SEARCH_PARAM = 'search';

export interface UseListFiltersOptions {
  /** false bo'lsa qidiruv faqat local state da (URL ga yozilmaydi) */
  persistSearchInUrl?: boolean;
  /**
   * Qidiruv uchun URL parametr kaliti (default: 'search').
   * Bitta sahifada bir nechta useListFilters ishlatilganda, har biriga
   * alohida kalit berish kerak — aks holda ular bir xil paramni yozib sikl hosil qiladi.
   */
  searchParam?: string;
  /**
   * URL parametr kalitlariga qo'shiladigan prefiks (search + barcha filtrlar uchun).
   * Bir sahifada bir nechta bir xil konfiguratsiyali instansiya (masalan forceMount
   * tablar) bo'lganda, har birini izolyatsiya qilish uchun. Backend'ga (params)
   * original nomlar bilan yuboriladi.
   */
  keyPrefix?: string;
}

/** Sortlash so'ralmaganda — hook baribir chaqiriladi, natijasi tashlanadi. */
const NO_SORT: ListSortOptions = { defaultSortBy: '' };

export function useListFilters<T extends Record<string, string>>(
  defaultFilters: T,
  debounceMs = 300,
  sortOptions?: ListSortOptions,
  options?: UseListFiltersOptions,
) {
  const persistSearchInUrl = options?.persistSearchInUrl ?? true;
  const keyPrefix = options?.keyPrefix ?? '';
  const searchParam = keyPrefix + (options?.searchParam ?? SEARCH_PARAM);
  const urlKey = useCallback((key: string) => keyPrefix + key, [keyPrefix]);
  const [searchParams, setSearchParams] = useSearchParams();
  // Hook har doim chaqiriladi (shartli chaqiruv — hook qoidalarini buzadi),
  // natija esa sortlash so'ralgan bo'lsagina ishlatiladi.
  const sortState = useListSort(sortOptions ?? NO_SORT);
  const sort = sortOptions ? sortState : null;
  const skipUrlToLocalSync = useRef(false);

  const filterKeySignature = Object.keys(defaultFilters).sort().join(',');
  const filterKeys = useMemo(
    () =>
      filterKeySignature
        ? (filterKeySignature.split(',') as (keyof T)[])
        : ([] as (keyof T)[]),
    [filterKeySignature],
  );

  const [search, setSearch] = useState(() =>
    persistSearchInUrl ? (searchParams.get(searchParam) ?? '') : '',
  );
  const debouncedSearch = useDebouncedValue(search, debounceMs);

  const filters = useMemo(() => {
    const result = {} as T;
    for (const key of filterKeys) {
      result[key] = (searchParams.get(urlKey(String(key))) ?? '') as T[keyof T];
    }
    return result;
  }, [searchParams, filterKeys, urlKey]);

  // URL → local: faqat searchParams o'zgarganda (tashqi navigatsiya yoki clear)
  useEffect(() => {
    if (!persistSearchInUrl) return;

    if (skipUrlToLocalSync.current) {
      skipUrlToLocalSync.current = false;
      return;
    }

    const urlSearch = searchParams.get(searchParam) ?? '';
    setSearch((current) => {
      if (current === urlSearch) return current;
      if (debouncedSearch.trim() !== search.trim()) return current;
      return urlSearch;
    });
    // search/debounced faqat guard uchun — dependency ga qo'shilmaydi (sikl oldini olish)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, persistSearchInUrl]);

  // local → URL
  useEffect(() => {
    if (!persistSearchInUrl) return;

    const trimmedSearch = search.trim();
    const trimmedDebounced = debouncedSearch.trim();
    if (trimmedDebounced !== trimmedSearch) return;

    setSearchParams(
      (prev) => {
        const urlSearch = prev.get(searchParam) ?? '';
        if (trimmedDebounced === urlSearch) return prev;
        skipUrlToLocalSync.current = true;
        const next = new URLSearchParams(prev);
        if (trimmedDebounced) next.set(searchParam, trimmedDebounced);
        else next.delete(searchParam);
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, search, setSearchParams, persistSearchInUrl, searchParam]);

  const setFilter = useCallback(
    <K extends keyof T>(key: K, value: T[K]) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(urlKey(String(key)), value);
          else next.delete(urlKey(String(key)));
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams, urlKey],
  );

  const setFilters = useCallback(
    (patch: Partial<T>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (value) next.set(urlKey(key), value as string);
            else next.delete(urlKey(key));
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams, urlKey],
  );

  const clearAll = useCallback(() => {
    setSearch('');
    skipUrlToLocalSync.current = true;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (persistSearchInUrl) {
          next.delete(searchParam);
        }
        for (const key of filterKeys) {
          next.delete(urlKey(String(key)));
        }
        if (sortOptions) {
          next.delete(SORT_BY_PARAM);
          next.delete(SORT_ORDER_PARAM);
        }
        return next;
      },
      { replace: true },
    );
  }, [
    filterKeys,
    setSearchParams,
    sortOptions,
    persistSearchInUrl,
    urlKey,
    searchParam,
  ]);

  /**
   * Filtr va saralashni BITTA yozuvda tozalaydi (qidiruv va `keep` qoladi):
   * ketma-ket ikki `setSearchParams` bir-birining natijasini ko'rmaydi.
   */
  const resetFilters = useCallback(
    (keep: (keyof T)[] = []) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const key of filterKeys) {
            if (!keep.includes(key)) next.delete(urlKey(String(key)));
          }
          if (sortOptions) {
            next.delete(SORT_BY_PARAM);
            next.delete(SORT_ORDER_PARAM);
          }
          return next;
        },
        { replace: true },
      );
    },
    [filterKeys, setSearchParams, sortOptions, urlKey],
  );

  const hasActiveFilters = useMemo(() => {
    if (search.trim()) return true;
    return Object.values(filters).some((value) => value !== '');
  }, [search, filters]);

  const params = useMemo(() => {
    const result: Record<string, string> = {};
    const effectiveSearch =
      search.trim() === '' ? '' : debouncedSearch.trim();
    if (effectiveSearch) result.search = effectiveSearch;
    for (const [key, value] of Object.entries(filters)) {
      if (value) result[key] = value as string;
    }
    if (sort) {
      result.sortBy = sort.sortParams.sortBy;
      result.sortOrder = sort.sortParams.sortOrder;
    }
    return result;
  }, [debouncedSearch, search, filters, sort]);

  return {
    search,
    setSearch,
    filters,
    setFilter,
    setFilters,
    clearAll,
    resetFilters,
    hasActiveFilters,
    params,
    sortBy: sort?.sortBy,
    sortOrder: sort?.sortOrder,
    toggleSort: sort?.toggleSort,
    setSort: sort?.setSort,
  };
}
