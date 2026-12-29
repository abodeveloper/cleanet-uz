import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { breakdownApi } from '../api/breakdown.api';
import type { FaultDecision, MyBreakdown } from '../breakdown.types';

const MINE = [...queryKeys.orders.all, 'breakdown'] as const;

/** Vazifalar, reys, taxta va mashinalar — nosozlik hammasiga tegadi. */
function refreshAll(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: queryKeys.orders.all });
  qc.invalidateQueries({ queryKey: queryKeys.orders.tasksSummary });
  qc.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
  qc.invalidateQueries({ queryKey: ['operations'] });
  qc.invalidateQueries({ queryKey: ['driver-tracking'] });
}

export function useMyBreakdown() {
  return useQuery({ queryKey: MINE, queryFn: breakdownApi.mine, refetchInterval: 30_000 });
}

function useAct<V, R>(fn: (v: V) => Promise<R>, done?: (r: R) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      const mine = r as Partial<MyBreakdown> | undefined;
      if (mine && 'incoming' in mine) {
        qc.setQueryData(MINE, { fault: mine.fault ?? null, incoming: mine.incoming ?? [] });
      }
      refreshAll(qc);
      done?.(r);
    },
    onError: appToast.fromError,
  });
}

export const useReportFault = () => useAct(breakdownApi.report);
export const useStartRescue = () => useAct(breakdownApi.start);
export const useTakeCargo = () =>
  useAct(
    (v: { faultId: string; orderIds: string[] }) => breakdownApi.take(v.faultId, v.orderIds),
    (r) => {
      if (r.taken) appToast.success('dispatch.breakdown.tookToast', { count: r.items });
    },
  );
export const useFixedByDriver = () =>
  useAct(breakdownApi.fixedByDriver, () => appToast.success('dispatch.breakdown.fixedToast'));
export const useVehicleFixed = () =>
  useAct(breakdownApi.fixed, () => appToast.success('dispatch.breakdown.fixedToast'));
export const useDecideFault = () =>
  useAct(
    (v: { faultId: string; decision: FaultDecision }) => breakdownApi.decide(v.faultId, v.decision),
    () => appToast.success('dispatch.breakdown.decidedToast'),
  );
