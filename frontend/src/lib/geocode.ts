/**
 * Manzil ↔ koordinata (OpenStreetMap Nominatim) va koordinata yordamchilari.
 *
 * Alohida fayl, chunki MOBIL ham shuni ishlatadi: `map-utils.ts` da leaflet va
 * `import.meta` bor — ular Metro bundle'ida ishlamaydi. Bu yerda esa faqat
 * `fetch` va sof funksiyalar, ya'ni ikkala platformada bir xil natija.
 */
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

/**
 * «Yo'l» va «Xaritada ochish» tugmalari qaysi ilovani ochadi — korxona
 * sozlamasi («Sozlamalar → Ish qoidalari»), backend aksi
 * `common/settings/navigation-app.ts`. Bu Cleanet ICHIDAGI xarita emas
 * (u OpenStreetMap), faqat tashqi ilovaga havola: kalit va limit yo'q.
 */
export type NavigationApp = 'yandex' | 'google';

export const NAVIGATION_APPS: readonly NavigationApp[] = ['yandex', 'google'];

/** O'zbekistonda haydovchilar asosan Yandex ishlatadi. */
export const DEFAULT_NAVIGATION_APP: NavigationApp = 'yandex';

export function resolveNavigationApp(value: unknown): NavigationApp {
  return NAVIGATION_APPS.includes(value as NavigationApp)
    ? (value as NavigationApp)
    : DEFAULT_NAVIGATION_APP;
}

/**
 * Joriy joydan nuqtagacha yo'nalish (avtomobilda). Veb havola: kompyuterda
 * sayt, telefonda (ilova o'rnatilgan bo'lsa) ilova ochiladi.
 */
export function buildRouteLink(lat: number, lng: number, app: NavigationApp): string {
  return app === 'yandex'
    ? `https://yandex.uz/maps/?rtext=~${lat},${lng}&rtt=auto`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/** Nuqtani xaritada ko'rsatish. Yandex'da `pt` — avval UZUNLIK, keyin kenglik. */
export function buildPlaceLink(lat: number, lng: number, app: NavigationApp): string {
  return app === 'yandex'
    ? `https://yandex.uz/maps/?pt=${lng},${lat}&z=17&l=map`
    : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

/** Koordinata yo'q — manzil matni bo'yicha qidiruv. */
export function buildAddressSearchLink(address: string, app: NavigationApp): string {
  const q = encodeURIComponent(address.trim());
  return app === 'yandex'
    ? `https://yandex.uz/maps/?text=${q}`
    : `https://www.google.com/maps/search/?api=1&query=${q}`;
}

/**
 * Telefonda navigator ILOVASINING o'zi (faqat mobil ilova). Yandex'da —
 * Navigator; o'rnatilmagan bo'lsa ochish rad etiladi va chaqiruvchi
 * `buildRouteLink` ga qaytadi. Google'da alohida sxema shart emas: veb
 * havola Google Maps ilovasini o'zi ochadi.
 */
export function buildNavigatorAppLink(
  lat: number,
  lng: number,
  app: NavigationApp,
): string | null {
  return app === 'yandex'
    ? `yandexnavi://build_route_on_map?lat_to=${lat}&lon_to=${lng}`
    : null;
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
