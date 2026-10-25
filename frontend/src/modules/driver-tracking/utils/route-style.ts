/**
 * Kun yo'lini chizish — sof qoidalar (web `FleetMap` va mobil `FleetMapView`
 * bir xil chizsin). SinoTrack naqshi: chiziq TEZLIK bo'yicha bo'yaladi —
 * sekin (tirbandlik) sariq, oddiy yashil, chegaradan tez qizil; har ~1 km da
 * yo'nalish strelkasi.
 */
export type SpeedBand = 'slow' | 'normal' | 'fast';

export const ROUTE_BAND_COLOR: Record<SpeedBand, string> = {
  slow: '#f59e0b',
  normal: '#10b981',
  fast: '#ef4444',
};
/** Oq ramka — chiziq xaritadagi yo'l va binolardan ajralsin. */
export const ROUTE_CASING_COLOR = '#ffffff';

/** Shundan sekin — «sekin» (tirbandlik, mahalla ichi). */
export const SLOW_KMH = 15;
/** Korxonada tezlik chegarasi o'chiq bo'lsa — qizil shundan. */
export const DEFAULT_FAST_KMH = 90;

export function speedBand(kmh: number | null, limitKmh: number | null): SpeedBand {
  if (kmh == null) return 'normal';
  if (kmh > (limitKmh ?? DEFAULT_FAST_KMH)) return 'fast';
  return kmh < SLOW_KMH ? 'slow' : 'normal';
}

type RoutePoint = { lat: number; lng: number; speed?: number | null };

/**
 * Bir xil rangdagi ketma-ket bo'laklar. Har bo'lak oldingisining oxirgi
 * nuqtasidan boshlanadi — chiziqda uzilish bo'lmasin. Nuqtaning tezligi
 * (m/s) shu nuqtaga KELGAN bo'lakning rangini beradi.
 */
export function routeSegments(points: RoutePoint[], limitKmh: number | null) {
  const out: { band: SpeedBand; path: [number, number][] }[] = [];
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const kmh = p.speed == null ? null : p.speed * 3.6;
    const band = speedBand(kmh, limitKmh);
    const prev = points[i - 1];
    const last = out[out.length - 1];
    if (last && last.band === band) last.path.push([p.lat, p.lng]);
    else out.push({ band, path: [[prev.lat, prev.lng], [p.lat, p.lng]] });
  }
  return out;
}

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Yo'nalish, gradus (0 — shimol, soat mili bo'yicha). */
export function bearingDeg(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return (Math.atan2(y, x) * 180) / Math.PI + 360;
}

/**
 * Yo'nalish strelkalari — har `everyM` metrda (standart 1 km), bo'lak
 * o'rtasida, yurish tomonga qaragan. Juda qisqa yo'lda bittasi o'rtada.
 */
export function routeArrows(points: { lat: number; lng: number }[], everyM = 1000) {
  const out: { lat: number; lng: number; bearing: number }[] = [];
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = distanceM(a, b);
    if (d < 5) continue;
    acc += d;
    if (acc >= everyM) {
      acc = 0;
      out.push({ lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2, bearing: bearingDeg(a, b) % 360 });
    }
  }
  return out;
}

/** Sichqoncha ostidagi nuqta — chiziq ustida «12:04 · 52 km/soat». */
export function nearestRoutePoint<T extends { lat: number; lng: number }>(points: T[], at: { lat: number; lng: number }) {
  let best: T | null = null;
  let bestD = Infinity;
  for (const p of points) {
    const d = (p.lat - at.lat) ** 2 + ((p.lng - at.lng) * Math.cos(rad(at.lat))) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
