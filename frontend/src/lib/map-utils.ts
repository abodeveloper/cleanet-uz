/** Leaflet + OpenStreetMap yordamchilari */

export type MapCoordinates = [number, number];

export type GeocodeResult = {
  lat: number;
  lng: number;
  displayName: string;
};

export type GeolocationErrorCode = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

const TASHKENT_CENTER: MapCoordinates = [41.2995, 69.2401];

const NOMINATIM_HEADERS: HeadersInit = {
  Accept: 'application/json',
  'Accept-Language': 'uz,ru,en',
};

export function getDefaultMapCenter(): MapCoordinates {
  return TASHKENT_CENTER;
}

export function formatCoordinates(lat: number, lng: number, precision = 6): string {
  return `${lat.toFixed(precision)}, ${lng.toFixed(precision)}`;
}

export function buildMapLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
}

/** Haydovchi navigatsiyasi — Google Maps yo'nalish */
export function buildNavigationLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function parseMapCoordinate(value?: string | number | null): number | null {
  if (value == null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function hasMapCoordinates(
  lat?: string | number | null,
  lng?: string | number | null,
): boolean {
  return parseMapCoordinate(lat) != null && parseMapCoordinate(lng) != null;
}

async function nominatimFetch<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: NOMINATIM_HEADERS });

  if (!response.ok) {
    throw new Error('Manzil qidiruv xizmati javob bermadi');
  }

  return response.json() as Promise<T>;
}

export async function geocodeAddress(query: string): Promise<GeocodeResult | null> {
  const params = new URLSearchParams({
    q: query,
    format: 'json',
    limit: '1',
    countrycodes: 'uz',
  });

  const data = await nominatimFetch<
    Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>
  >(`https://nominatim.openstreetmap.org/search?${params}`);

  const first = data[0];
  if (!first) return null;

  return {
    lat: Number(first.lat),
    lng: Number(first.lon),
    displayName: first.display_name,
  };
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeocodeResult | null> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    format: 'json',
    zoom: '18',
    addressdetails: '1',
  });

  const data = await nominatimFetch<{
    lat: string;
    lon: string;
    display_name?: string;
  }>(`https://nominatim.openstreetmap.org/reverse?${params}`);

  if (!data.display_name) return null;

  return {
    lat: Number(data.lat),
    lng: Number(data.lon),
    displayName: data.display_name,
  };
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
