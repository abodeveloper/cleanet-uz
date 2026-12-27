import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { ordersApi } from '../api/orders.api';
import type { DriverTask } from '../types/order.types';
import { driverTodayKeys } from '../utils/driver-now';
import { routeStopKey } from '../utils/driver-trip';
import { WORKSHOP_STOP_KEY } from '../utils/workshop-stop';
import { useActiveDriverStop } from './useActiveDriverStop';
import { useDriverRoute } from './useDriverRoute';
import { useTasksSummary } from './useOrders';

export type NextDriverStop =
  | { kind: 'workshop' }
  | { kind: 'customer'; phase: 'pickup' | 'delivery'; active: boolean; task: DriverTask };

/** Reysdagi yetkazish mashinada (`in_van`) yoki hali tsexda (`assigned`) bo'lishi mumkin. */
const LISTS = {
  pickup: { phase: 'pickup', stage: 'assigned', limit: 100 },
  loaded: { phase: 'delivery', stage: 'in_van', limit: 100 },
  held: { phase: 'delivery', stage: 'assigned', limit: 100 },
} as const;

/**
 * Bosh sahifadagi «Keyingi manzil» — «Hozir» ekrani bilan BIR tartibdan: hozirgi
 * mijoz, bo'lmasa bugungi reysning birinchisi. So'rovlar ham o'sha ekranniki
 * (kesh kaliti bir xil), shuning uchun ikkinchi hisob paydo bo'lmaydi.
 */
export function useNextDriverStop(): NextDriverStop | null {
  const activeStop = useTasksSummary().data?.activeStop ?? null;
  const active = useActiveDriverStop();
  const key = driverTodayKeys(useDriverRoute().data)[0];
  const next = activeStop || !key || key === WORKSHOP_STOP_KEY ? null : key;
  const load = (params: (typeof LISTS)[keyof typeof LISTS], enabled: boolean) => ({
    queryKey: queryKeys.orders.myTasks(params),
    queryFn: () => ordersApi.getMyDriverTasks(params),
    enabled,
  });
  const isPickup = Boolean(next?.startsWith('pickup'));
  const pickups = useQuery(load(LISTS.pickup, isPickup)).data?.data;
  const loaded = useQuery(load(LISTS.loaded, Boolean(next) && !isPickup)).data?.data;
  const held = useQuery(load(LISTS.held, Boolean(next) && !isPickup)).data?.data;

  if (active) return { kind: 'customer', active: true, ...active };
  if (activeStop || !key) return null;
  if (key === WORKSHOP_STOP_KEY) return { kind: 'workshop' };
  const phase = isPickup ? 'pickup' : 'delivery';
  const task = [...(isPickup ? (pickups ?? []) : [...(loaded ?? []), ...(held ?? [])])].find(
    (x) => routeStopKey(phase, x.id) === key,
  );
  return task ? { kind: 'customer', phase, active: false, task } : null;
}
