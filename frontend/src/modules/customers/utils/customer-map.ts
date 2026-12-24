/**
 * Mijozlar xaritasi — sof mantiq (UI'siz, web va mobil ulashadi).
 *
 * Nuqtalarni guruhlash kutubxonasiz: ekrandagi piksel to'ri bo'yicha.
 * `leaflet.markercluster` qo'shish bitta ekran uchun yangi bog'liqlik va
 * uning o'z CSS'i bo'lardi; bu yerda 5 000 nuqtagacha oddiy to'r yetarli.
 */

import type { CustomerSegment } from '../constants';

export interface CustomerMapPoint {
  id: string;
  fullName: string;
  phoneNumber: string;
  address: string | null;
  segment: CustomerSegment | null;
  debtBalance: number;
  lat: number;
  lng: number;
  openOrders: number;
}

export interface CustomerMapCompany {
  name: string;
  address: string | null;
  /** Sex nuqtasi (davomat sozlamasidagi sex joyi). `null` — belgilanmagan. */
  location: { lat: number; lng: number } | null;
}

export interface CustomerMapResponse {
  company: CustomerMapCompany;
  points: CustomerMapPoint[];
  /** Filtrga mos, lekin joyi kiritilmagan mijozlar — xaritada YO'Q. */
  missingLocation: number;
  /** Server chegarasidan ko'p bo'lsa — eng yangilari qaytgan. */
  truncated: boolean;
}

/**
 * Nuqta rangi BITTA savolga javob beradi: «bu mijoz bilan hozir ish bormi?».
 * Qarz birinchi — u pul va rahbardan harakat kutadi; ochiq buyurtma —
 * ish davom etyapti; qolgani — oddiy mijoz.
 */
export type CustomerMapTone = 'debt' | 'open' | 'idle';

export const CUSTOMER_MAP_TONES: readonly CustomerMapTone[] = ['debt', 'open', 'idle'];

export function customerMapTone(point: Pick<CustomerMapPoint, 'debtBalance' | 'openOrders'>): CustomerMapTone {
  if (point.debtBalance > 0) return 'debt';
  if (point.openOrders > 0) return 'open';
  return 'idle';
}

export interface ProjectedPoint<T> {
  item: T;
  x: number;
  y: number;
}

export interface MapCluster<T> {
  items: T[];
  /** Guruh markazi — a'zolarning o'rtachasi (piksel). */
  x: number;
  y: number;
}

/**
 * Piksel to'ri bo'yicha guruhlash. Bitta katakka tushganlar bitta guruh;
 * markaz — a'zolar o'rtachasi, ya'ni belgi nuqtalar turgan joyda chiqadi
 * (katak burchagida emas).
 */
export function clusterByGrid<T>(points: ProjectedPoint<T>[], cellSize: number): MapCluster<T>[] {
  const cells = new Map<string, { items: T[]; sx: number; sy: number }>();
  for (const p of points) {
    const key = `${Math.floor(p.x / cellSize)}:${Math.floor(p.y / cellSize)}`;
    const cell = cells.get(key);
    if (cell) {
      cell.items.push(p.item);
      cell.sx += p.x;
      cell.sy += p.y;
    } else {
      cells.set(key, { items: [p.item], sx: p.x, sy: p.y });
    }
  }
  return [...cells.values()].map((c) => ({
    items: c.items,
    x: c.sx / c.items.length,
    y: c.sy / c.items.length,
  }));
}

/**
 * Guruhda qarzdor bormi. Guruh o'zi neytral chiziladi va qarzdor bo'lsa
 * faqat burchagida belgi oladi: butun guruhni bitta qarzdor bo'yicha
 * bo'yash har guruhni sariq qilib, xarita «hamma joyda qarz» deb o'qilardi.
 */
export function clusterHasDebt(items: Pick<CustomerMapPoint, 'debtBalance'>[]): boolean {
  return items.some((item) => item.debtBalance > 0);
}

/** Ikki nuqta orasidagi to'g'ri chiziq masofasi (metr, haversine). */
export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Sexdan masofa bo'yicha guruhlar (km chegaralari). Rahbar uchun savol —
 * «mijozlarimiz qanchalik uzoqda?»: yetkazish narxi va haydovchi yo'li
 * shunga bog'liq. Chegaralar yaxlit va shahar ichidagi tabiiy oraliqlar.
 */
export const DISTANCE_BAND_LIMITS_KM = [3, 10] as const;

export type DistanceBand = 'near' | 'mid' | 'far';

export function distanceBand(meters: number): DistanceBand {
  const km = meters / 1000;
  if (km <= DISTANCE_BAND_LIMITS_KM[0]) return 'near';
  if (km <= DISTANCE_BAND_LIMITS_KM[1]) return 'mid';
  return 'far';
}

export function countDistanceBands(
  points: { lat: number; lng: number }[],
  origin: { lat: number; lng: number },
): Record<DistanceBand, number> {
  const counts: Record<DistanceBand, number> = { near: 0, mid: 0, far: 0 };
  for (const p of points) counts[distanceBand(distanceMeters(origin, p))] += 1;
  return counts;
}
