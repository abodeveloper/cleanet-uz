/** Leaflet + OpenStreetMap yordamchilari */

export * from './geocode';
import type { GeolocationErrorCode, MapCoordinates } from './geocode';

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
