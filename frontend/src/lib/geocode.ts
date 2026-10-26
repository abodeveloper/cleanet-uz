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

/** Taklif ro‘yxati uchun: asosiy qator + ikkinchi (kulrang) qator. */
export type GeocodeLabel = {
  primary: string;
  secondary: string;
  /** Formaga yoziladigan ixcham manzil. */
  shortAddress: string;
};

export type GeolocationErrorCode = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

const TASHKENT_CENTER: MapCoordinates = [41.2995, 69.2401];

const GEOCODE_DROP =
  /^(o['ʻʼ`]?zbekiston|uzbekistan|узбекистан|\d{5,6})$/i;

/**
 * Kirill → lotin + ruscha atama → o‘zbekcha.
 * Backend `geo-place-rules.toUzbekPlaceName` bilan bir xil mantiq.
 */
const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', ғ: "g'", д: 'd', е: 'e', ё: 'yo',
  ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', қ: 'q', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ў: "o'",
  ф: 'f', х: 'x', ҳ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: "'", ь: '', ы: 'i', э: 'e', ю: 'yu', я: 'ya',
};

export function toLatin(text: string): string {
  if (!/[\u0400-\u04FF]/.test(text)) return text;
  return [...text]
    .map((ch, i, all) => {
      const low = ch.toLowerCase();
      const prev = all[i - 1];
      const lat =
        low === 'е' && (!prev || /[\s\-«"(]/.test(prev)) ? 'ye' : CYR[low];
      if (lat === undefined) return ch;
      return ch === low ? lat : lat.charAt(0).toUpperCase() + lat.slice(1);
    })
    .join('');
}

/** «ulitsa X» emas — «X ko‘chasi»; sof o‘zbek lotin. */
export function toUzbekPlaceName(text: string): string {
  let s = toLatin(text).trim();
  if (!s) return s;

  s = s.split(/\.\s+/)[0].trim();
  s = s.replace(/\bA[xh]oli\s+punkti\b/gi, '');

  s = s.replace(/([A-Za-z'ʻʼ]+?)sk(?:iy|aya|oye|iy)\b/gi, '$1');

  s = s.replace(/\bulitsa\s+([^,]+)/gi, (_, n: string) => `${n.trim()} ko'chasi`);
  s = s.replace(/\b([^,]+?)\s+ulitsa\b/gi, (_, n: string) => `${n.trim()} ko'chasi`);
  s = s.replace(/\bprospekt\s+([^,]+)/gi, (_, n: string) => `${n.trim()} shoh ko'chasi`);
  s = s.replace(/\b([^,]+?)\s+prospekt\b/gi, (_, n: string) => `${n.trim()} shoh ko'chasi`);
  s = s.replace(
    /\b(maxallya|maxalla|makhalla|mahallya|mahalla)\s+([^,]+)/gi,
    (_m, _t, n: string) => `${n.trim()} mahallasi`,
  );
  s = s.replace(
    /\b([^,]+?)\s+(maxallya|maxalla|makhalla|mahallya)\b/gi,
    (_m, n: string) => `${n.trim()} mahallasi`,
  );
  s = s.replace(/\bpereulok\s+([^,]+)/gi, (_, n: string) => `${n.trim()} tor ko'chasi`);
  s = s.replace(/\b([^,]+?)\s+pereulok\b/gi, (_, n: string) => `${n.trim()} tor ko'chasi`);
  s = s.replace(/\bshosse\s+([^,]+)/gi, (_, n: string) => `${n.trim()} yo'li`);
  s = s.replace(/\b([^,]+?)\s+shosse\b/gi, (_, n: string) => `${n.trim()} yo'li`);
  s = s.replace(/\b([^,]+?)\s+rayon\b/gi, (_, n: string) => `${n.trim()} tumani`);
  s = s.replace(/\b([^,]+?)\s+district\b/gi, (_, n: string) => `${n.trim()} tumani`);
  s = s.replace(/\b([^,]+?)\s+gorod\b/gi, (_, n: string) => `${n.trim()} shahri`);
  s = s.replace(/\b([^,]+?)\s+oblast\b/gi, (_, n: string) => `${n.trim()} viloyati`);

  s = s.replace(/\bulitsa\b/gi, "ko'cha");
  s = s.replace(/\bprospekt\b/gi, "shoh ko'chasi");
  s = s.replace(/\bpereulok\b/gi, "tor ko'cha");
  s = s.replace(/\bshosse\b/gi, "yo'l");
  s = s.replace(/\brayon\b/gi, 'tumani');
  s = s.replace(/\bdistrict\b/gi, 'tumani');
  s = s.replace(/\bgorod\b/gi, 'shahri');
  s = s.replace(/\boblast\b/gi, 'viloyati');
  s = s.replace(/\bkvartal\b/gi, 'mavze');
  s = s.replace(/\bdom\b/gi, 'uy');
  s = s.replace(/\bTumani\b/g, 'tumani');

  return s
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/,\s*,+/g, ',')
    .replace(/^,\s*|,\s*$/g, '')
    .trim();
}

/**
 * Nominatimning uzun satrini Google/Yandex uslubida qisqartiradi:
 * «ko‘cha» tepada, tuman/shahar pastda; indeks va mamlakat yo‘q.
 */
export function formatGeocodeHit(displayName: string): GeocodeLabel {
  const uzbek = toUzbekPlaceName(displayName);
  const parts = uzbek
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !GEOCODE_DROP.test(p));

  const primary = parts[0] ?? uzbek.trim();
  const rest = parts.slice(1, 4);
  return {
    primary,
    secondary: rest.join(' · '),
    shortAddress: parts.slice(0, 3).join(', ') || primary,
  };
}

const NOMINATIM_HEADERS: HeadersInit = {
  Accept: 'application/json',
  'Accept-Language': 'uz,en',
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

/**
 * Server proxy (`GET /geo/…`) — rate-limit va kesh. Token yo‘q yoki
 * 401 (mijoz PWA) bo‘lsa Nominatimga qaytadi.
 *
 * `undefined` = API ishlamadi (fallback kerak);
 * massiv/null = server javobi.
 */
async function searchViaApi(query: string): Promise<GeocodeResult[] | undefined> {
  try {
    const { api } = await import('@/api');
    const { data } = await api.get<{ results: GeocodeResult[] }>('/geo/search', {
      params: { q: query },
    });
    return data.results ?? [];
  } catch {
    return undefined;
  }
}

async function reverseViaApi(
  lat: number,
  lng: number,
): Promise<GeocodeResult | null | undefined> {
  try {
    const { api } = await import('@/api');
    const { data } = await api.get<{ result: GeocodeResult | null }>('/geo/reverse', {
      params: { lat, lng },
    });
    return data.result ?? null;
  } catch {
    return undefined;
  }
}

/** Nominatim to‘g‘ridan-to‘g‘ri (API yo‘q / 401). */
async function nominatimSearch(query: string): Promise<GeocodeResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'json',
    limit: '5',
    countrycodes: 'uz',
  });

  const data = await nominatimFetch<
    Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>
  >(`https://nominatim.openstreetmap.org/search?${params}`);

  return data.map((row) => ({
    lat: Number(row.lat),
    lng: Number(row.lon),
    displayName: toUzbekPlaceName(row.display_name),
  }));
}

/**
 * Manzil matni → bir nechta taklif (operator tanlaydi, keyin xaritada
 * tasdiqlaydi). Bo‘sh massiv = topilmadi.
 */
export async function searchAddresses(query: string): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const viaApi = await searchViaApi(q);
  if (viaApi !== undefined) return viaApi;
  return nominatimSearch(q);
}

/** Eng yaxshi bitta natija — eski chaqiruvlar uchun. */
export async function geocodeAddress(query: string): Promise<GeocodeResult | null> {
  const results = await searchAddresses(query);
  return results[0] ?? null;
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeocodeResult | null> {
  const viaApi = await reverseViaApi(lat, lng);
  if (viaApi !== undefined) return viaApi;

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
    displayName: toUzbekPlaceName(data.display_name),
  };
}
