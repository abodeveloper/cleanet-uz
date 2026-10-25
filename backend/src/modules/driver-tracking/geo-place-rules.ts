/**
 * Joy nomi — OpenStreetMap Nominatim javobidan SinoTrack'dagidek yorliq:
 * «Ko'cha, mahalla, tuman». Sof funksiyalar (test qilinadi).
 *
 * Kesh ~55 m katakda: ko'cha darajasida aniq bo'lsin (100 m katakka ikki
 * ko'cha tushardi), lekin bir joyda turgan mashina har safar so'ramasin —
 * Nominatim siyosati sekundiga 1 so'rov.
 */

/** Katak qadami — 0,0005° (~55 m kenglikda). */
const GRID = 2000;

/** Kesh kaliti — 0,0005° katak (bazada 4 xona kasr). */
export function placeKey(
  lat: number,
  lng: number,
): { latKey: number; lngKey: number } {
  return {
    latKey: Math.round(lat * GRID) / GRID,
    lngKey: Math.round(lng * GRID) / GRID,
  };
}

export interface NominatimAddress {
  road?: string;
  residential?: string;
  neighbourhood?: string;
  quarter?: string;
  hamlet?: string;
  village?: string;
  locality?: string;
  suburb?: string;
  town?: string;
  city?: string;
  city_district?: string;
  county?: string;
  district?: string;
  state?: string;
}

/** «Arg'un mahallasi. Xuja Hayron axoli punkti» → «Arg'un mahallasi»; «Tumani» → «tumani». */
function clean(s: string | undefined): string | null {
  if (!s) return null;
  const first = s.split(/\.\s+/)[0].trim();
  return first ? first.replace(/\bTumani\b/g, 'tumani') : null;
}

/**
 * «Qatortol ko'chasi, Chilonzor-9, Chilonzor tumani» — ko'cha, mahalla
 * (qishloq) va tuman; ko'cha yo'q bo'lsa mahalla, tuman va shahar. Ko'pi
 * bilan uch qism, takrorsiz. Hech narsa topilmasa `null` (taxmin yozilmaydi).
 */
export function shortPlaceName(
  a: NominatimAddress | null | undefined,
): string | null {
  if (!a) return null;
  const road = clean(a.road);
  const local = clean(
    a.residential ??
      a.neighbourhood ??
      a.quarter ??
      a.village ??
      a.hamlet ??
      a.suburb ??
      a.locality,
  );
  const district = clean(a.county ?? a.district ?? a.city_district);
  const city = clean(a.city ?? a.town);
  const parts = [road, local, district ?? city, city]
    .filter((p): p is string => Boolean(p))
    .filter((p, i, all) => all.indexOf(p) === i)
    .slice(0, 3);
  return parts.length ? parts.join(', ') : clean(a.state);
}
