import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { ordersApi, type DriverRoutePhase } from '../api/orders.api';

/**
 * Reys taxmini — ekrandagi tartib bo'yicha. Tartib o'zgarsa (sudrash, ↑/↓,
 * «Optimal tartib») kalit o'zgaradi va darrov qayta hisoblanadi; haydovchi
 * yurgani sari vaqtlar ham yangilansin — yo'lda har daqiqada, aks holda 2.
 */
export function useDriverRoutePlan(
  /** `mixed` — «Bugungi reys»: `orderIds` o'rnida `phase:id` kalitlari. */
  phase: DriverRoutePhase | 'mixed',
  orderIds: string[],
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...queryKeys.orders.all, 'driver-route-plan', phase, orderIds.join(',')],
    queryFn: () =>
      phase === 'mixed'
        ? ordersApi.driverMixedRoutePlan(orderIds)
        : ordersApi.driverRoutePlan(phase, orderIds),
    // Bitta manzilda ham — «qachon yetib boraman?» savoli o'sha yerda ham bor.
    enabled: enabled && orderIds.length > 0,
    staleTime: 30_000,
    // Haydovchi yo'lda (faol manzil bor) — har daqiqada: kechikish keyingi
    // mijozlarga darrov sursin. Aks holda har 2 daqiqada.
    refetchInterval: (q) => (q.state.data?.summary.activeStop ? 60_000 : 120_000),
    placeholderData: (prev) => prev,
  });
}
