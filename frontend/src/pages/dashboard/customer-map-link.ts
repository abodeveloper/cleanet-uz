import { buildAddressSearchLink, buildRouteLink, parseMapCoordinate, type NavigationApp } from '@/lib/map-utils';
import type { DriverTask } from '@/modules/orders';

/** «Xaritada»: nuqta bo'lsa yo'l, bo'lmasa manzil bo'yicha qidiruv, manzil ham yo'q — tugma yo'q. */
export function customerMapLink(
  customer: DriverTask['customer'],
  app: NavigationApp,
): string | null {
  const lat = parseMapCoordinate(customer?.locationLat);
  const lng = parseMapCoordinate(customer?.locationLng);
  if (lat != null && lng != null) return buildRouteLink(lat, lng, app);
  return customer?.address?.trim() ? buildAddressSearchLink(customer.address, app) : null;
}
