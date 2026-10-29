import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { ordersApi } from '../api/orders.api';
import type { TripPauseReason, TripReturnReason } from '../utils/driver-trip';

const TRIP_KEY = [...queryKeys.orders.all, 'driver-trip'] as const;

/** Haydovchi safari holati — reys sarlavhasi va safar paneli. */
export function useDriverTrip(enabled = true) {
  return useQuery({
    queryKey: TRIP_KEY,
    queryFn: ordersApi.driverTrip,
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

/** Safar amali — keyin reys taxmini va ro'yxatlar qayta hisoblanadi. */
function useTripMutation<A>(fn: (arg: A) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.tasksSummary });
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
    },
    onError: appToast.fromError,
  });
}

export function usePauseDriverTrip() {
  return useTripMutation((a: { reason: TripPauseReason; minutes: number }) =>
    ordersApi.pauseDriverTrip(a.reason, a.minutes),
  );
}
/** To'xtash cho'zilsa — reja surilsin, dispetcherga signal chiqmasin. */
export function useExtendDriverTripPause() {
  return useTripMutation((minutes: number) => ordersApi.extendDriverTripPause(minutes));
}
export function useResumeDriverTrip() {
  return useTripMutation((_: void) => ordersApi.resumeDriverTrip());
}
export function useReturnToWorkshop() {
  return useTripMutation((reason: TripReturnReason) => ordersApi.returnToWorkshop(reason));
}
export function useCancelReturnToWorkshop() {
  return useTripMutation((_: void) => ordersApi.cancelReturnToWorkshop());
}
export function useHandoverAllPickups() {
  return useTripMutation((_: void) => ordersApi.handoverAllPickups());
}
