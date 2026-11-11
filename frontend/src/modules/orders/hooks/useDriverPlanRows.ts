import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { ordersApi } from '../api/orders.api';
import type { DriverTask } from '../types/order.types';
import { taskRouteDay, type RouteDay } from '../utils/route-day';

type Phase = 'pickup' | 'delivery';
export interface PlanRow {
  phase: Phase;
  stage: string;
  task: DriverTask;
}

const SOURCES: { phase: Phase; stage: string }[] = [
  { phase: 'delivery', stage: 'in_van' },
  { phase: 'delivery', stage: 'assigned' },
  { phase: 'pickup', stage: 'assigned' },
];

function useSource(phase: Phase, stage: string) {
  const params = { phase, stage, limit: 100 };
  return useQuery({
    queryKey: queryKeys.orders.myTasks(params),
    queryFn: () => ordersApi.getMyDriverTasks(params),
  });
}

/** Menga biriktirilgan ish kunlar bo'yicha — chiplar soni shu yerdan. */
export function useDriverPlanRows() {
  const a = useSource(SOURCES[0].phase, SOURCES[0].stage);
  const b = useSource(SOURCES[1].phase, SOURCES[1].stage);
  const c = useSource(SOURCES[2].phase, SOURCES[2].stage);
  const rows: (PlanRow & { day: RouteDay })[] = [a, b, c].flatMap((q, i) =>
    (q.data?.data ?? []).map((task) => ({
      ...SOURCES[i],
      task,
      day: taskRouteDay(task, SOURCES[i].phase),
    })),
  );
  return { rows, loading: a.isLoading || b.isLoading || c.isLoading };
}
