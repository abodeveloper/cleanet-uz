import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { orderRequestsApi } from '../api/order-requests.api';
import type { OrderRequestView } from '../types/order-request.types';

export const orderRequestKeys = {
  all: ['order-requests'] as const,
  list: (view: OrderRequestView, page: number) =>
    ['order-requests', 'list', view, page] as const,
  /** Badge va bo'lim sonlari — ro'yxatdan mustaqil. */
  counts: ['order-requests', 'counts'] as const,
};

export function useOrderRequests(view: OrderRequestView, page = 1) {
  return useQuery({
    queryKey: orderRequestKeys.list(view, page),
    queryFn: () => orderRequestsApi.list({ view, page, limit: 20 }),
    // Yangi so'rov mijoz kutib turgan payt — ro'yxat o'zi yangilanib tursin.
    refetchInterval: view === 'open' ? 60_000 : false,
  });
}

export function useOrderRequestCounts(enabled = true) {
  return useQuery({
    queryKey: orderRequestKeys.counts,
    queryFn: orderRequestsApi.counts,
    enabled,
    refetchInterval: 60_000,
  });
}

export function useRejectOrderRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; reason: string }) =>
      orderRequestsApi.reject(vars.id, vars.reason),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: orderRequestKeys.all }),
  });
}
