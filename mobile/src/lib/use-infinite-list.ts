import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { api } from '~/api/client';
import type { PaginatedResponse } from '~/api';

const PAGE_SIZE = 20;

export type ListParams = Record<string, string | number | boolean | undefined>;

/**
 * Sahifalangan endpointni mobil uchun cheksiz ro'yxatga aylantiradi.
 *
 * Web'da `usePaginatedQuery` sahifa raqamlarini ko'rsatadi — barmoq bilan
 * bu noqulay. Endpoint bir xil (`?page=&limit=`), faqat sahifalar ketma-ket
 * qo'shib boriladi (20 tadan).
 */
export function useInfiniteList<T>(
  queryKey: readonly unknown[],
  url: string,
  options?: { params?: ListParams; enabled?: boolean; limit?: number },
) {
  const params = options?.params;
  const limit = options?.limit ?? PAGE_SIZE;
  const queryClient = useQueryClient();

  const key = useMemo(
    () => [...queryKey, 'infinite', params, limit],
    [queryKey, params, limit],
  );

  const query = useInfiniteQuery({
    queryKey: key,
    initialPageParam: 1,
    enabled: options?.enabled ?? true,
    queryFn: async ({ pageParam }) => {
      const { data } = await api.get<PaginatedResponse<T>>(url, {
        params: { page: pageParam, limit, ...cleanParams(params) },
      });
      return data;
    },
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage ? lastPage.meta.page + 1 : undefined,
  });

  const items = useMemo(() => {
    const flat = query.data?.pages.flatMap((page) => page.data) ?? [];

    /*
     * Sahifalash `page/limit` (offset) bo'yicha: aylantirish paytida yangi
     * yozuv qo'shilsa, hamma narsa bir pozitsiyaga suriladi va chegaradagi
     * yozuv ikkinchi marta kelib qoladi. Kursorli sahifalash buni butunlay
     * yo'q qiladi, lekin u backendni ham o'zgartirishni talab qiladi —
     * shu paytgacha takrorni shu yerda kesamiz.
     */
    const seen = new Set<string>();
    return flat.filter((item) => {
      const id = (item as { id?: string })?.id;
      if (!id) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [query.data]);

  const loadMore = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  }, [query]);

  /**
   * Tortib yangilash — faqat BIRINCHI sahifa qayta so'raladi.
   *
   * TanStack cheksiz so'rovni yangilaganda yuklangan hamma sahifani ketma-ket
   * qayta so'raydi: 50 sahifa aylantirilgan bo'lsa, bitta tortish 50 ta so'rov
   * yuborardi. Shuning uchun avval keshdagi sahifalar birinchisigacha
   * qisqartiriladi — foydalanuvchi baribir tepada turibdi.
   */
  const refetch = useCallback(async () => {
    queryClient.setQueryData<InfiniteData<PaginatedResponse<T>, number>>(
      key,
      (old) =>
        old && old.pages.length > 1
          ? {
              pages: old.pages.slice(0, 1),
              pageParams: old.pageParams.slice(0, 1),
            }
          : old,
    );
    await query.refetch();
  }, [queryClient, key, query]);

  return {
    items,
    total: query.data?.pages[0]?.meta.total ?? 0,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: Boolean(query.hasNextPage),
    error: query.error,
    loadMore,
    refetch,
  };
}

/** Bo'sh filtrlar so'rovga qo'shilmasin — backend ularni «bor» deb hisoblaydi. */
function cleanParams(params?: ListParams): ListParams {
  if (!params) return {};
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== '' && value !== 'all',
    ),
  );
}
