import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';

type WorkCard = {
  itemId: string;
  shortId: string;
  orderId: string;
  orderNumber: number;
  orderType: string;
  isUrgent: boolean;
  customerName: string | null;
  orderNotes: string | null;
  serviceName: string;
  unitType: 'sq_meter' | 'piece' | 'kg';
  quantity: number;
  area: string | null;
  location: string | null;
  workId: string | null;
  workKey: string;
  workName: string;
  workerId: string | null;
  workerName: string | null;
};
/** Sexdagi qo'shimcha ish: kutyapti (`startedAt` yo'q) yoki bajarilyapti. */
export type ItemWork = WorkCard & { workId: string; startedAt: string | null };
export type DoneItemWork = WorkCard & { completedAt: string };

// `orders` ostida: jonli oqim (SSE) buyurtma ro'yxatlarini yangilaganda bu ham yangilanadi.
const key = [...queryKeys.orders.all, 'item-works'];

export function useItemWorks() {
  return useQuery({
    queryKey: key,
    queryFn: () => api.get<{ items: ItemWork[]; done: DoneItemWork[] }>('/item-works').then((r) => r.data),
  });
}

export function useItemWorksSummary(enabled: boolean) {
  return useQuery({
    queryKey: [...key, 'summary'],
    queryFn: () => api.get<{ enabled: boolean; count: number }>('/item-works/summary').then((r) => r.data),
    enabled,
  });
}

export type ItemWorkStep = 'start' | 'complete' | 'undo';

export function useChangeItemWork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, workId, step }: { itemId: string; workId: string; step: ItemWorkStep }) =>
      api.post(`/item-works/${itemId}/${workId}/${step}`),
    onSuccess: (_, { step }) => appToast.success(`toast.itemWorks.${step}`),
    onError: appToast.fromError,
    // Rad etilsa ham: odatda buyumni boshqa odam olgan — ro'yxat eskirgan.
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.orders.all }),
  });
}

/** Ish bo'yicha guruh: «Dazmol» ostida uning buyumlari. */
export function groupByWork<T extends { workKey: string; workName: string }>(items: T[]) {
  const groups = new Map<string, { key: string; name: string; items: T[] }>();
  for (const item of items) {
    const group = groups.get(item.workKey) ?? { key: item.workKey, name: item.workName, items: [] };
    group.items.push(item);
    groups.set(item.workKey, group);
  }
  return [...groups.values()];
}
