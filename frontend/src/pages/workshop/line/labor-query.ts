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

/** Shu bo'limda hozir yuvilayotgan / qadoqlanayotgan buyumlar. */
export function useActiveItems(lineId: string, side: Side) {
  const params = { department: side, stage: WORK_STAGES[side].active, limit: 100, ...lineParam(lineId) };
  return useQuery({
    queryKey: queryKeys.orders.workQueue(params),
    queryFn: () => ordersApi.getWorkQueue(params),
  });
}
