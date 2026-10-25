/**
 * Joy nomi (qishloq, mahalla, tuman) — OpenStreetMap Nominatim javobidan
 * qisqa yorliq. Sof funksiyalar (test qilinadi).
 *
 * Kesh ~100 m katakda (3 xona kasr): bir joyda turgan mashina har safar
 * so'ramasin, Nominatim siyosati esa sekundiga 1 so'rov.
 */

/** Kesh kaliti — 3 xona (~110 m kenglikda). */
export function placeKey(
  lat: number,
  lng: number,
): { latKey: number; lngKey: number } {
  return {
    latKey: Math.round(lat * 1000) / 1000,
    lngKey: Math.round(lng * 1000) / 1000,
  };
}

export interface NominatimAddress {
  hamlet?: string;
  village?: string;
  neighbourhood?: string;
  quarter?: string;
  suburb?: string;
  town?: string;
  city?: string;
  city_district?: string;
  county?: string;
  district?: string;
  state?: string;
  road?: string;
}

/**
 * «Qalqonota, Karmana tumani» — eng yaqin aholi punkti (yoki mahalla) va
 * tuman. Shahar ichida: «Yunusobod tumani, Toshkent». Hech narsa topilmasa —
 * yo'l nomi yoki `null` (taxmin yozilmaydi).
 */
export function shortPlaceName(
  a: NominatimAddress | null | undefined,
): string | null {
  if (!a) return null;
  const local =
    a.village ?? a.hamlet ?? a.neighbourhood ?? a.quarter ?? a.suburb ?? null;
  const city = a.city ?? a.town ?? null;
  const district = a.county ?? a.city_district ?? a.district ?? null;
  const parts = (local ? [local, city ?? district] : [city, district])
    .filter((p): p is string => Boolean(p && p.trim()))
    .filter((p, i, all) => all.indexOf(p) === i);
  if (parts.length) return parts.slice(0, 2).join(', ');
  return a.road ?? a.state ?? null;
}
