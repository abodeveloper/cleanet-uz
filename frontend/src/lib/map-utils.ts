/** Leaflet + OpenStreetMap yordamchilari */

export * from './geocode';
import type { Map as LeafletMap } from 'leaflet';
import type { GeolocationErrorCode, MapCoordinates } from './geocode';

/** Dialog/animatsiya yoki unmount paytida Leaflet `_leaflet_pos` xatosini oldini oladi. */
export function safeInvalidateMapSize(map: LeafletMap | null | undefined): void {
  if (!map) return;

  const container = map.getContainer();
  if (
    !container.isConnected ||
    container.clientWidth === 0 ||
    container.clientHeight === 0
  ) {
    return;
  }

  try {
    map.invalidateSize({ animate: false });
  } catch {
    // Pane hali tayyor bo'lmasligi mumkin — keyingi resize/intersection da qayta uriniladi.
  }
}

export function getBrowserGeolocation(options?: PositionOptions): Promise<MapCoordinates> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('unsupported' satisfies GeolocationErrorCode));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve([position.coords.latitude, position.coords.longitude]);
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(new Error('denied' satisfies GeolocationErrorCode));
          return;
        }
        if (error.code === error.TIMEOUT) {
          reject(new Error('timeout' satisfies GeolocationErrorCode));
          return;
        }
        reject(new Error('unavailable' satisfies GeolocationErrorCode));
      },
      {
        enableHighAccuracy: true,
        timeout: 15_000,
        maximumAge: 60_000,
        ...options,
      },
    );
  });
}

/** Joy + telefon aytgan aniqlik (metr) — «Shu yerda turibman» shu bilan tanlaydi. */
export function getBrowserPosition(
  options?: PositionOptions,
): Promise<{ lat: number; lng: number; accuracy: number | null }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('unsupported' satisfies GeolocationErrorCode));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: Number.isFinite(p.coords.accuracy) ? p.coords.accuracy : null,
        }),
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(new Error('denied' satisfies GeolocationErrorCode));
          return;
        }
        if (error.code === error.TIMEOUT) {
          reject(new Error('timeout' satisfies GeolocationErrorCode));
          return;
        }
        reject(new Error('unavailable' satisfies GeolocationErrorCode));
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0, ...options },
    );
  });
}

export function configureLeafletIcons(L: typeof import('leaflet')) {
  const iconUrl = new URL('leaflet/dist/images/marker-icon.png', import.meta.url).toString();
  const iconRetinaUrl = new URL('leaflet/dist/images/marker-icon-2x.png', import.meta.url).toString();
  const shadowUrl = new URL('leaflet/dist/images/marker-shadow.png', import.meta.url).toString();

  const icon = L.icon({
    iconUrl,
    iconRetinaUrl,
    shadowUrl,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41],
  });

  L.Marker.prototype.options.icon = icon;
}
