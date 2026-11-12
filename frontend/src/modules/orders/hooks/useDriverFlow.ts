import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { driverFlowStep, driverTodayKeys, firstRouteStop, type DriverFlowStep } from '../utils/driver-now';
import { useConfirmEnRoute, useStartDelivery, useTasksSummary } from './useOrders';
import { useDriverRoute } from './useDriverRoute';
import { useDriverTrip } from './useDriverTrip';

/** Haydovchi kunining bosqichi va «Yo'lga chiqish» — web va mobil BITTA. */
export function useDriverFlow(): {
  step: DriverFlowStep | null;
  start: () => void;
  starting: boolean;
  canStart: boolean;
  /** To'xtashda — ish amallari o'chiriladi, avval «Davom etish». */
  paused: boolean;
  /** Sexda turgan yetkazishlar soni — nega sexga borish kerakligi. */
  toLoad: number;
} {
  const route = useDriverRoute().data;
  const trip = useDriverTrip().data;
  const summary = useTasksSummary().data;
  const duty = useMyDuty().data;
  const dutyActive = isDutyActive(duty);
  const enRoute = useConfirmEnRoute();
  const startDelivery = useStartDelivery();
  const today = driverTodayKeys(route);
  const first = firstRouteStop(today);
  const paused = trip?.mode === 'paused';
  const start = () => {
    if (paused) return;
    if (first?.phase === 'pickup') enRoute.mutate(first.orderId);
    else if (first) startDelivery.mutate(first.orderId);
  };
  const step =
    route && trip
      ? driverFlowStep({
          dutyActive,
          overnightVan: duty?.vanOrders.filter((o) => o.overnight && o.phase === 'pickup').length,
          tripMode: trip.mode,
          hasActive: Boolean(summary?.activeStop),
          toLoad: route.toLoad ?? 0,
          order: today,
          vanPickups: summary?.driverStages?.pickup?.in_van ?? 0,
        })
      : null;
  return {
    step,
    start,
    starting: enRoute.isPending || startDelivery.isPending,
    canStart: Boolean(first) && !paused,
    paused,
    toLoad: route?.toLoad ?? 0,
  };
}
