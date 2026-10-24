import type { VehicleDayHistory } from "../types";

type RoutePoint = VehicleDayHistory["points"][number];

/** O'ynatish tezligi — bir qadamda nechta nuqta o'tiladi (nuqtalar ~30 s oralig'ida). */
export const PLAYBACK_SPEEDS = { slow: 1, normal: 4, fast: 12 } as const;
export type PlaybackSpeed = keyof typeof PLAYBACK_SPEEDS;
/** Bir qadam necha millisekund. */
export const PLAYBACK_TICK_MS = 200;

/** O'ynatish kadri: xaritadagi «o'ynatuvchi» belgi va panel matni shundan. */
export interface PlaybackFrame {
  lat: number;
  lng: number;
  at: string;
  /** km/soat; tracker bermagan bo'lsa `null`. */
  speedKmh: number | null;
  course: number | null;
}

export function playbackFrame(
  points: RoutePoint[],
  index: number,
): PlaybackFrame | null {
  const p = points[Math.max(0, Math.min(points.length - 1, index))];
  if (!p) return null;
  return {
    lat: p.lat,
    lng: p.lng,
    at: p.recordedAt,
    speedKmh: p.speed == null ? null : Math.round(p.speed * 3.6),
    course: p.course ?? null,
  };
}

/**
 * Vaqtga eng yaqin nuqta — xronologiyadagi qator bosilganda o'ynatish aynan
 * o'sha paytga o'tadi. Nuqtalar vaqt bo'yicha tartiblangan (ikkilik qidiruv).
 */
export function nearestPointIndex(points: RoutePoint[], at: string): number {
  if (points.length === 0) return 0;
  const t = Date.parse(at);
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (Date.parse(points[mid].recordedAt) < t) lo = mid + 1;
    else hi = mid;
  }
  if (
    lo > 0 &&
    Math.abs(Date.parse(points[lo - 1].recordedAt) - t) <=
      Math.abs(Date.parse(points[lo].recordedAt) - t)
  ) {
    return lo - 1;
  }
  return lo;
}

/**
 * Jonli yo'l: kun yo'lining oxiri mashinaning HOZIRGI joyiga ulanadi —
 * belgi 10 s da, yo'l esa so'rovda yangilanadi, aks holda mashina chiziq
 * oxiridan uzilib «oldinda» turardi. Faqat yangiroq joy qo'shiladi.
 */
export function liveRoute<
  P extends { lat: number; lng: number; recordedAt?: string },
>(
  points: P[],
  live: { lat: number; lng: number; recordedAt: string } | null,
): (P | { lat: number; lng: number; recordedAt: string })[] {
  if (!live || points.length === 0) return points;
  const last = points[points.length - 1];
  if (
    last.recordedAt &&
    Date.parse(live.recordedAt) <= Date.parse(last.recordedAt)
  )
    return points;
  return [...points, live];
}
