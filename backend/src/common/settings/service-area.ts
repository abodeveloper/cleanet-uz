/**
 * XIZMAT HUDUDI — sex nuqtasi atrofidagi DOIRA.
 *
 * Operator manzilni qidiruvdan tanlaydi va natija ba'zan boshqa shahardagi
 * shu nomli ko'cha bo'ladi; bot esa mijozning joyini qayerdan yuborsa ham
 * qabul qilardi. Hudud ikkalasini ushlaydi, lekin XODIMNI TO'SMAYDI:
 * operator hududdan tashqaridagi buyurtmani ochaveradi, tizim faqat aytadi
 * («sexdan 48 km»). Mijoz kanali (bot, Kabinet) — korxona tanlaydi:
 * `flag` (qabul qilinadi, operator belgini ko'radi — STANDART) yoki
 * `reject` (so'rov qabul qilinmaydi, mijozga telefon ko'rsatiladi).
 *
 * Radius kiritilmaguncha hudud YO'Q (`radiusKm: null`) — tizim bilmagan
 * chegarani o'zi o'ylab topmaydi. Markaz saqlanmaydi: u korxonaning yagona
 * nuqtasi (`attendance_rules.location`, sex joyi).
 */
export const SERVICE_AREA_RADIUS_KM = { min: 1, max: 300 } as const;
export const SERVICE_AREA_OUTSIDE_MODES = ['flag', 'reject'] as const;
export type ServiceAreaOutsideMode = (typeof SERVICE_AREA_OUTSIDE_MODES)[number];

export type ServiceArea = {
  /** `null` — hudud belgilanmagan (tekshiruv ham, ogohlantirish ham yo'q). */
  radiusKm: number | null;
  /** Mijoz kanalidan hududdan tashqaridagi so'rov. */
  outside: ServiceAreaOutsideMode;
};

export const DEFAULT_SERVICE_AREA: ServiceArea = { radiusKm: null, outside: 'flag' };

export type GeoPoint = { lat: number; lng: number };

export function sanitizeServiceArea(raw: unknown): ServiceArea {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = Number(src.radiusKm);
  const radiusKm =
    src.radiusKm == null || src.radiusKm === '' || !Number.isFinite(n) || n <= 0
      ? null
      : Math.min(
          SERVICE_AREA_RADIUS_KM.max,
          Math.max(SERVICE_AREA_RADIUS_KM.min, Math.round(n)),
        );
  const outside = SERVICE_AREA_OUTSIDE_MODES.includes(src.outside as ServiceAreaOutsideMode)
    ? (src.outside as ServiceAreaOutsideMode)
    : 'flag';
  return { radiusKm, outside };
}

/** To'g'ri chiziq bo'yicha masofa (km). */
export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Nuqta hududga nisbatan qayerda. `null` — hukm YO'Q: radius kiritilmagan,
 * sex nuqtasi yoki tekshiriladigan nuqta yo'q (taxmin qilinmaydi).
 */
export function serviceAreaCheck(
  area: ServiceArea,
  center: GeoPoint | null | undefined,
  point: GeoPoint | null | undefined,
): { distanceKm: number; outside: boolean } | null {
  if (area.radiusKm == null || !center || !point) return null;
  if (![center.lat, center.lng, point.lat, point.lng].every(Number.isFinite)) {
    return null;
  }
  const d = distanceKm(center, point);
  return { distanceKm: Math.round(d * 10) / 10, outside: d > area.radiusKm };
}

/** Qidiruv shu to'rtburchak ICHIDAN boshlanadi (hududdan bir oz keng). */
export function serviceAreaSearchBox(
  center: GeoPoint,
  radiusKm: number,
): { minLat: number; maxLat: number; minLng: number; maxLng: number } {
  // Chegaradagi manzil ham chiqsin: 20% zaxira, kamida 5 km.
  const reach = radiusKm + Math.max(5, radiusKm * 0.2);
  const dLat = reach / 111;
  const dLng = reach / (111 * Math.max(0.2, Math.cos((center.lat * Math.PI) / 180)));
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return {
    minLat: r(center.lat - dLat),
    maxLat: r(center.lat + dLat),
    minLng: r(center.lng - dLng),
    maxLng: r(center.lng + dLng),
  };
}
