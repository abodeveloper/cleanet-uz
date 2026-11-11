import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { ordersApi } from '../api/orders.api';
import type { DriverRouteMode } from '../utils/driver-trip';

const ROUTE_KEY = [...queryKeys.orders.all, 'driver-route'] as const;

/** «Bugungi reys» — tartib (avval yetkazish / aralash …) va navbat. */
export function useDriverRoute(enabled = true) {
  return useQuery({
    queryKey: ROUTE_KEY,
    queryFn: ordersApi.driverRoute,
    enabled,
    staleTime: 15_000,
  });
}

function useRouteMutation<A>(fn: (arg: A) => Promise<unknown>, toast?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      if (toast) appToast.success(toast);
    },
    onError: appToast.fromError,
  });
}

/** Tartib almashsa navbat serverda O'ZI qayta quriladi. */
export function useSetDriverRouteMode() {
  return useRouteMutation((mode: DriverRouteMode) => ordersApi.setDriverRouteMode(mode));
}
/** «Mashina to'ldi» — sexda qolganlari keyingi safarga. */
export function useSetDriverVanFull() {
  return useRouteMutation((input: { full: boolean; skip?: boolean }) => ordersApi.setDriverVanFull(input));
}
export function useReorderDriverRoute() {
  return useRouteMutation(
    (order: string[]) => ordersApi.reorderDriverRoute(order),
    'toast.orders.driverRouteReordered',
  );
}
export function useOptimizeDriverRoute() {
  return useRouteMutation((_: void) => ordersApi.optimizeDriverRoute());
}
