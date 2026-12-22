import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import {
  api,
  DEFAULT_PAGE_SIZE,
  type PaginatedResponse,
} from '@/api';

interface UsePaginatedQueryOptions {
  params?: Record<string, string | number | undefined>;
  enabled?: boolean;
  /** Presence kabi tez o‘zgaradigan ro‘yxatlar uchun. */
  refetchInterval?: number | false;
}

export function usePaginatedQuery<T>(
  queryKey: readonly unknown[],
  url: string,
  options?: UsePaginatedQueryOptions,
) {
  const [page, setPage] = useState(1);
  const [limit, setLimitState] = useState(DEFAULT_PAGE_SIZE);
  const params = options?.params;
  const paramsKey = useMemo(() => JSON.stringify(params ?? {}), [params]);

  // Filtr o'zgarsa — birinchi sahifaga. Effekt emas, render davomida
  // tuzatiladi (React'ning "props o'zgarganda holatni moslash" namunasi):
  // effektdagi setState ortiqcha render bosqichini keltirib chiqaradi.
  const [prevParamsKey, setPrevParamsKey] = useState(paramsKey);
  if (paramsKey !== prevParamsKey) {
    setPrevParamsKey(paramsKey);
    setPage(1);
  }

  const query = useQuery({
    queryKey: [...queryKey, 'paginated', page, limit, params],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<T>>(url, {
        params: { page, limit, ...params },
      });
      return data;
    },
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refetchInterval,
    placeholderData: (previousData, previousQuery) => {
      if (!previousData || !previousQuery) return undefined;
      const previousParams = previousQuery.queryKey.at(-1);
      if (JSON.stringify(previousParams) !== paramsKey) return undefined;
      return previousData;
    },
  });

  const goToPage = useCallback((nextPage: number) => {
    setPage(Math.max(1, nextPage));
  }, []);

  const setLimit = useCallback((nextLimit: number) => {
    setLimitState(nextLimit);
    setPage(1);
  }, []);

  const resetPage = useCallback(() => {
    setPage(1);
  }, []);

  return {
    data: query.data?.data ?? [],
    meta: query.data?.meta,
    groups: query.data?.groups,
    page,
    limit,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    goToPage,
    setLimit,
    resetPage,
    refetch: query.refetch,
  };
}
