/**
 * Yandex Suggest + Places + Geocoder → Cleanet hit.
 * Suggest faqat matn/uri beradi; koordinata Geocoder `uri=` dan.
 * Geocoder Point.pos — «lng lat»; Places geometry — [lng, lat].
 */

import { toUzbekPlaceName } from './geo-place-rules';
import type { GeocodeHit } from './geocode-rules';

/** O‘zbekiston taxminiy chegarasi (Yandex bbox: lon,lat~lon,lat). */
export const UZ_BBOX = '55.9,37.1~73.2,45.6';

/** ~80 m — bir xil nuqta deb hisoblash (Places + Geocoder dublikati). */
const DEDUPE_DEG = 0.0007;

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
  // Geocoderda «name» ko‘pincha qisqa toponim; formatted — to‘liq manzil.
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

/** Search/reverse Geocoder JSON dan hitlar. */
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

type PlacesFeature = {
  geometry?: { type?: string; coordinates?: number[] };
  properties?: {
    name?: string;
    description?: string;
    CompanyMetaData?: { name?: string; address?: string };
    GeocoderMetaData?: { text?: string; Address?: { formatted?: string } };
  };
};

/**
 * Places (search-maps) GeoJSON → hit.
 * Stadion/market uchun: avval kompaniya/joy nomi, keyin manzil.
 */
export function mapYandexPlacesFeature(
  feature: PlacesFeature,
): GeocodeHit | null {
  const coords = feature.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const p = feature.properties ?? {};
  const company = p.CompanyMetaData?.name?.trim();
  const placeName = p.name?.trim();
  const addr =
    p.CompanyMetaData?.address?.trim() ||
    p.GeocoderMetaData?.Address?.formatted?.trim() ||
    p.GeocoderMetaData?.text?.trim() ||
    p.description?.trim();

  const title = company || placeName;
  const raw = title
    ? addr && !addr.toLowerCase().includes(title.toLowerCase())
      ? `${title}, ${addr}`
      : title
    : addr;
  if (!raw) return null;

  return {
    lat,
    lng,
    displayName: toUzbekPlaceName(raw),
  };
}

export function mapYandexPlacesResponse(body: unknown): GeocodeHit[] {
  const features =
    (body as { features?: PlacesFeature[] })?.features ?? [];
  const hits: GeocodeHit[] = [];
  for (const f of features) {
    const hit = mapYandexPlacesFeature(f);
    if (hit) hits.push(hit);
  }
  return hits;
}

type SuggestResult = {
  title?: { text?: string };
  subtitle?: { text?: string };
  address?: { formatted_address?: string };
  /** Geocoder `uri=` — Suggest o‘zi koordinata bermaydi. */
  uri?: string;
};

/** Yozishdagi taklif — keyin Geocoder bilan nuqtaga aylantiriladi. */
export type YandexSuggestHint = {
  label: string;
  uri?: string;
};

/**
 * Geosuggest qatori → hint (koordinatasiz).
 * `attrs=uri` so‘ralganda uri keladi; bo‘lmasa faqat matn.
 */
export function mapYandexSuggestResult(
  row: SuggestResult,
): YandexSuggestHint | null {
  const title = row.title?.text?.trim();
  const subtitle = row.subtitle?.text?.trim();
  const formatted = row.address?.formatted_address?.trim();
  const raw =
    formatted ||
    (title
      ? subtitle && !subtitle.toLowerCase().includes(title.toLowerCase())
        ? `${title}, ${subtitle}`
        : title
      : subtitle);
  if (!raw) return null;
  const uri = row.uri?.trim();
  return {
    label: raw,
    ...(uri ? { uri } : {}),
  };
}

export function mapYandexSuggestResponse(body: unknown): YandexSuggestHint[] {
  const rows = (body as { results?: SuggestResult[] })?.results ?? [];
  const hints: YandexSuggestHint[] = [];
  for (const row of rows) {
    const hint = mapYandexSuggestResult(row);
    if (hint) hints.push(hint);
  }
  return hints;
}

/** Bir so‘rovda nechta Suggest uri Geocoder’ga yuboriladi. */
export const SUGGEST_RESOLVE_LIMIT = 3;

/**
 * Suggest (yozish) → Places (joy) → Geocoder (manzil);
 * yaqin dublikatlar tashlanadi.
 */
export function mergeYandexHits(
  places: GeocodeHit[],
  geocoder: GeocodeHit[],
  limit: number,
  suggest: GeocodeHit[] = [],
): GeocodeHit[] {
  const out: GeocodeHit[] = [];
  const add = (hit: GeocodeHit) => {
    if (out.length >= limit) return;
    const dup = out.some(
      (h) =>
        Math.abs(h.lat - hit.lat) < DEDUPE_DEG &&
        Math.abs(h.lng - hit.lng) < DEDUPE_DEG,
    );
    if (!dup) out.push(hit);
  };
  for (const h of suggest) add(h);
  for (const h of places) add(h);
  for (const h of geocoder) add(h);
  return out;
}
