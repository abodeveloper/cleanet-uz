import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { ordersApi } from '@/modules/orders/api/orders.api';

export type Side = 'wash' | 'pack';

export const WORK_STAGES = {
  wash: { waiting: 'queued', active: 'washing' },
  pack: { waiting: 'queue', active: 'packaging' },
} as const;

/** Bo'limi yo'q korxonada (`all`) filtr yuborilmaydi. */
export const lineParam = (lineId: string) => (lineId === 'all' ? {} : { washLine: lineId });

/** Shu bo'limda bajarilgan ish soni: ofisga — hammaniki, xodimga — o'ziniki. */
export function useDoneCount(lineId: string, side: Side, period?: 'today') {
  const params = { department: side, stage: 'done', limit: 1, ...(period ? { period } : {}), ...lineParam(lineId) };
  const { data } = useQuery({
    queryKey: queryKeys.orders.workQueue(params),
    queryFn: () => ordersApi.getWorkQueue(params),
  });
  return data?.meta.total;
}

/** Qadoqlash navbati / qurimoqda soni (`stage=queue|drying`). */
export function usePackStageCount(lineId: string, stage: 'queue' | 'drying') {
  const params = { department: 'pack' as const, stage, limit: 1, ...lineParam(lineId) };
  const { data } = useQuery({
    queryKey: queryKeys.orders.workQueue(params),
    queryFn: () => ordersApi.getWorkQueue(params),
  });
  return data?.meta.total;
}
