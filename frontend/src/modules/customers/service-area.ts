/**
 * XIZMAT HUDUDI — sex nuqtasi atrofidagi doira (backend
 * `common/settings/service-area.ts` bilan bir xil qoida; web va mobil
 * ulashadi, UI import qilinmaydi).
 *
 * Xodimni TO'SMAYDI: operator hududdan tashqaridagi nuqtani saqlay oladi,
 * forma faqat aytadi («sexdan 48 km»). Radius kiritilmagan yoki sex nuqtasi
 * yo'q bo'lsa hukm YO'Q — server bunday holda hududni umuman yubormaydi.
 */
export const SERVICE_AREA_RADIUS_KM = { min: 1, max: 300 } as const;
export const SERVICE_AREA_OUTSIDE_MODES = ['flag', 'reject'] as const;
export type ServiceAreaOutsideMode = (typeof SERVICE_AREA_OUTSIDE_MODES)[number];

/** `/companies/branding` dagi ishlaydigan hudud (radius + markaz). */
export type ActiveServiceArea = {
  radiusKm: number;
  outside: ServiceAreaOutsideMode;
  center: { lat: number; lng: number };
};

/** Sozlamalar formasidagi shakl: radius — matn (bo'sh = belgilanmagan). */
export type ServiceAreaForm = { radiusKm: string; outside: ServiceAreaOutsideMode };

export const EMPTY_SERVICE_AREA_FORM: ServiceAreaForm = { radiusKm: '', outside: 'flag' };

export function readServiceAreaForm(raw: unknown): ServiceAreaForm {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = Number(src.radiusKm);
  return {
    radiusKm: src.radiusKm != null && Number.isFinite(n) && n > 0 ? String(n) : '',
    outside: src.outside === 'reject' ? 'reject' : 'flag',
  };
}

export function serializeServiceAreaForm(form: ServiceAreaForm) {
  const n = Number(form.radiusKm);
  return {
    radiusKm: form.radiusKm.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null,
    outside: form.outside,
  };
}

export function distanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Nuqta hududdan tashqaridami va sexdan necha km. `null` — hukm yo'q. */
export function serviceAreaCheck(
  area: ActiveServiceArea | null | undefined,
  lat: number | null | undefined,
  lng: number | null | undefined,
): { distanceKm: number; outside: boolean } | null {
  if (!area || lat == null || lng == null) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const d = distanceKm(area.center, { lat, lng });
  return { distanceKm: Math.round(d * 10) / 10, outside: d > area.radiusKm };
}

/** «48 km» / «3,4 km» — 10 km dan uzoqda kasr ortiqcha. */
export function areaKmText(km: number): string {
  return km >= 10 ? String(Math.round(km)) : String(Math.round(km * 10) / 10).replace('.', ',');
}
