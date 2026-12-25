import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { lossesApi } from '../api/losses.api';
import type {
  LossCaseDetail,
  LossListParams,
  ReopenLossCaseInput,
  ResolveLossCaseInput,
} from '../types/losses.types';

export function useLossCases(params: LossListParams, enabled = true) {
  return useQuery({
    queryKey: queryKeys.losses.list({ ...params }),
    queryFn: () => lossesApi.list(params),
    enabled,
  });
}

export function useLossCounts(enabled = true) {
  return useQuery({
    queryKey: queryKeys.losses.counts,
    queryFn: lossesApi.counts,
    enabled,
  });
}

export function useLossStaffOptions(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.losses.all, 'staff-options'],
    queryFn: lossesApi.staffOptions,
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useLossCase(id: string | null) {
  return useQuery({
    queryKey: queryKeys.losses.detail(id ?? ''),
    queryFn: () => lossesApi.detail(id as string),
    enabled: !!id,
  });
}

/**
 * Yopish to'liq ishni qaytaradi, shuning uchun kesh qayta so'rovsiz
 * yangilanadi. Ro'yxat va sonlar esa boshqa kalitda — ular qayta so'raladi
 * (ish bo'limdan chiqib ketadi).
 */
function useLossMutation<TVars>(fn: (vars: TVars) => Promise<LossCaseDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.losses.detail(data.id), data);
      queryClient.invalidateQueries({ queryKey: queryKeys.losses.all });
      // Buyum sahifasidagi «yo'qotish» bloki ham shu ma'lumotdan chiziladi.
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}

export function useResolveLossCase() {
  return useLossMutation<{ id: string; data: ResolveLossCaseInput }>((v) =>
    lossesApi.resolve(v.id, v.data),
  );
}

export function useReopenLossCase() {
  return useLossMutation<{ id: string; data: ReopenLossCaseInput }>((v) =>
    lossesApi.reopen(v.id, v.data),
  );
}

/**
 * «Topildi» — BUYUM amali, shuning uchun `/orders/items/:id/found` ga
 * boradi; ish esa o'sha tranzaksiyada `FOUND` natijasi bilan o'zi
 * yopiladi. Ruxsat `loss_resolve` da: buyumni izlayotgan odam topilganini
 * o'zi qayd etadi.
 *
 * Ishning O'ZI qaytmaydi (javob — buyurtma), shuning uchun kesh
 * `useLossMutation` dagidek yangilanmaydi, qayta so'raladi.
 */
export function useMarkLossItemFound() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.markItemFound(itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.losses.all });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}

/** «Xato yozuv edi» — bu ham BUYUM amali: buyum bekor bo'ladi, ish o'zi yopiladi. */
export function useMarkLossItemMistake() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { itemId: string; reason: string }) =>
      ordersApi.cancelOrderItem(v.itemId, v.reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.losses.all });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}
