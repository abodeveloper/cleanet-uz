/**
 * Manzil qidiruv kaliti va natija shakli — sof funksiyalar.
 *
 * Nominatim O‘zbekiston uchun ko‘pincha kirill/ruscha nom beradi —
 * ekranda sof o‘zbek lotin (`toUzbekPlaceName`).
 */

import { toUzbekPlaceName } from './geo-place-rules';

export type GeocodeHit = {
  lat: number;
  lng: number;
  displayName: string;
};

export type GeocodeProvider = 'yandex' | 'nominatim';

/** Kesh kaliti: kichik harf, ortiqcha bo‘shliqlar yo‘q, 200 belgigacha. */
export function normalizeSearchQuery(raw: string): string | null {
  const key = raw.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200);
  return key.length >= 2 ? key : null;
}

/**
 * Keshda manba farqlanadi: Yandex yoqilganda eski Nominatim javobi
 * «yaxshi» deb qaytmasin. `y2:` = Places+Geocoder (eski `y:` faqat
 * Geocoder edi). `y3:` = Places+Geocoder+Nominatim. `y4:` = +Suggest.
 */
export function cacheQueryKey(
  provider: GeocodeProvider,
  normalizedQuery: string,
): string {
  const prefix = provider === 'yandex' ? 'y4:' : 'n:';
  return (prefix + normalizedQuery).slice(0, 200);
}

/** Eski kesh / ruscha atamani sof o‘zbek lotinga. */
export function latinizeHit(hit: GeocodeHit): GeocodeHit {
  return { ...hit, displayName: toUzbekPlaceName(hit.displayName) };
}

/** Nominatim qatoridan Cleanet hit (nom — o‘zbek lotin). */
export function mapNominatimHit(row: {
  lat?: string;
  lon?: string;
  display_name?: string;
}): GeocodeHit | null {
  const lat = Number(row.lat);
  const lng = Number(row.lon);
  const displayName = row.display_name?.trim();
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !displayName) {
    return null;
  }
  return { lat, lng, displayName: toUzbekPlaceName(displayName) };
}
