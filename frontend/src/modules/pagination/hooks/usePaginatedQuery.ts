import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  DEFAULT_PAGE_SIZE,
  type PaginatedResponse,
} from '@/api';

interface UsePaginatedQueryOptions {
  params?: Record<string, string | number | undefined>;
  enabled?: boolean;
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
  const paramsKeyRef = useRef(paramsKey);
  paramsKeyRef.current = paramsKey;

  useEffect(() => {
    setPage(1);
  }, [paramsKey]);

  const query = useQuery({
    queryKey: [...queryKey, 'paginated', page, limit, params],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<T>>(url, {
        params: { page, limit, ...params },
      });
      return data;
    },
    enabled: options?.enabled ?? true,
    placeholderData: (previousData, previousQuery) => {
      if (!previousData || !previousQuery) return undefined;
      const previousParams = previousQuery.queryKey.at(-1);
      if (JSON.stringify(previousParams) !== paramsKeyRef.current) return undefined;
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
