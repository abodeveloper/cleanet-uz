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
  segment: CustomerSegment;
  debtBalance: number;
  lat: number;
  lng: number;
  openOrders: number;
}

export interface CustomerMapResponse {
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

/** Guruhning rangi — eng «muhim» a'zosiniki (bitta qarzdor ham ko'rinsin). */
export function clusterTone(items: Pick<CustomerMapPoint, 'debtBalance' | 'openOrders'>[]): CustomerMapTone {
  let tone: CustomerMapTone = 'idle';
  for (const item of items) {
    const t = customerMapTone(item);
    if (t === 'debt') return 'debt';
    if (t === 'open') tone = 'open';
  }
  return tone;
}
