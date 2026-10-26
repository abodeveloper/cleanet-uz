/**
 * Yandex Geocoder → Cleanet hit.
 * Point.pos — «lng lat» (Nominatimdan FARQI: avval uzunlik).
 */

import { toUzbekPlaceName } from './geo-place-rules';
import type { GeocodeHit } from './geocode-rules';

/** O‘zbekiston taxminiy chegarasi (Yandex bbox: lon,lat~lon,lat). */
export const UZ_BBOX = '55.9,37.1~73.2,45.6';

export type YandexGeoObject = {
  name?: string;
  description?: string;
  Point?: { pos?: string };
  metaDataProperty?: {
    GeocoderMetaData?: {
      text?: string;
      Address?: { formatted?: string };
    };
  };
};

/** «69.24 41.31» → { lng, lat }. */
export function parseYandexPos(
  pos: string | undefined,
): { lat: number; lng: number } | null {
  if (!pos?.trim()) return null;
  const [lngRaw, latRaw] = pos.trim().split(/\s+/);
  const lng = Number(lngRaw);
  const lat = Number(latRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export function mapYandexGeoObject(obj: YandexGeoObject): GeocodeHit | null {
  const point = parseYandexPos(obj.Point?.pos);
  if (!point) return null;
  const meta = obj.metaDataProperty?.GeocoderMetaData;
  const raw =
    meta?.Address?.formatted?.trim() ||
    meta?.text?.trim() ||
    [obj.name, obj.description].filter(Boolean).join(', ').trim();
  if (!raw) return null;
  return {
    lat: point.lat,
    lng: point.lng,
    displayName: toUzbekPlaceName(raw),
  };
}

/** Search/reverse JSON dan hitlar. */
export function mapYandexResponse(body: unknown): GeocodeHit[] {
  const members =
    (
      body as {
        response?: {
          GeoObjectCollection?: {
            featureMember?: Array<{ GeoObject?: YandexGeoObject }>;
          };
        };
      }
    )?.response?.GeoObjectCollection?.featureMember ?? [];

  const hits: GeocodeHit[] = [];
  for (const m of members) {
    const hit = m.GeoObject ? mapYandexGeoObject(m.GeoObject) : null;
    if (hit) hits.push(hit);
  }
  return hits;
}
