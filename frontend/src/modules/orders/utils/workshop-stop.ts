import type { DriverTask } from '../types/order.types';
import {
  routeStopEta,
  routeStopKm,
  type RouteEstimate,
  type RouteStopEstimate,
} from './driver-route-plan';

type T = (key: string, params?: Record<string, string | number>) => string;

/** «Bugungi reys» dagi sex to'xtashi kaliti (server `WORKSHOP_STOP_ID`). */
export const WORKSHOP_STOP_KEY = 'workshop';

/**
 * Sexdan olinadigan gilam QAYERDA — ombor joyi (buyurtma darajasida),
 * bo'lmasa qadoqlash javonlari (buyum darajasida, takrorsiz). Web va mobil
 * sex to'xtashi kartasi shuni ko'rsatadi.
 */
export function workshopPickupPlaces(task: DriverTask): string[] {
  const warehouse = (task as { warehouseLocation?: string | null }).warehouseLocation;
  if (warehouse) return [warehouse];
  const racks = (task.items ?? [])
    .map((item) => item.rackNumber)
    .filter((x): x is string => Boolean(x));
  return [...new Set(racks)];
}

/**
 * Joy YORLIG'I bilan: «Javon D2» / «Ombor A». Yolg'iz «D2» nima ekani
 * bilinmasdi (foydalanuvchi ko'rsatgan).
 */
export function workshopPickupPlaceLabels(t: T, task: DriverTask): string[] {
  const warehouse = (task as { warehouseLocation?: string | null }).warehouseLocation;
  const key = warehouse ? 'tasks.driver.workshopStop.warehouse' : 'tasks.driver.workshopStop.rack';
  return workshopPickupPlaces(task).map((code) => t(key, { code }));
}

/**
 * Sex to'xtashining vaqt qatori. Hisob sexdan boshlangan bo'lsa (joy
 * noma'lum yoki hali ishga chiqmagan) «~16:25 yetib borasiz · sexdan 0 km»
 * ma'nosiz edi — u yerda reys BOSHLANADI.
 */
export function workshopStopLine(
  t: T,
  estimate: (RouteStopEstimate & { from?: string | null }) | undefined,
  index: number,
): string | null {
  const startsHere =
    index === 0 && (estimate?.from === 'workshop' || (estimate?.km != null && estimate.km < 0.1));
  if (startsHere) return t('tasks.driver.workshopStop.startsHere');
  const eta = routeStopEta(t, estimate);
  const km = routeStopKm(t, estimate, {
    first: index === 0,
    from: (estimate?.from ?? null) as RouteEstimate['from'],
  });
  const parts = [index === 0 ? t('tasks.driver.routeNext') : null, eta, km].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}
