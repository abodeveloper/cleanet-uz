/**
 * «Bitta tashrif» — bir joydagi bir nechta ish (masalan, tozasini topshirib,
 * kirini olib ketish). Shu masofadan yaqin manzillar BITTA to'xtash:
 * reysda ketma-ket turadi va «bir vaqtda bitta mijoz» qoidasi ularni
 * to'smaydi. Backend va web/mobil bir xil raqam (guard).
 */
export const SAME_SPOT_METERS = 60;

type Pt = { lat?: number | string | null; lng?: number | string | null };

export function sameSpot(a: Pt | null | undefined, b: Pt | null | undefined): boolean {
  if (!a || !b) return false;
  const la = Number(a.lat), lo = Number(a.lng), lb = Number(b.lat), lob = Number(b.lng);
  if (a.lat == null || b.lat == null || a.lng == null || b.lng == null) return false;
  if (![la, lo, lb, lob].every(Number.isFinite)) return false;
  if ((la === 0 && lo === 0) || (lb === 0 && lob === 0)) return false;
  const dy = (la - lb) * 111_320;
  const dx = (lo - lob) * 111_320 * Math.cos(((la + lb) / 2) * (Math.PI / 180));
  return Math.hypot(dx, dy) <= SAME_SPOT_METERS;
}

/**
 * Ketma-ket turgan bir joydagi manzillarni bitta TASHRIF qilib guruhlaydi
 * (reys ro'yxati ularni bir ramkada ko'rsatadi). Tartib o'zgarmaydi.
 */
export function groupSameVisits<T>(items: T[], pointOf: (item: T) => Pt | null): T[][] {
  const groups: T[][] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && sameSpot(pointOf(last[0]), pointOf(item))) last.push(item);
    else groups.push([item]);
  }
  return groups;
}
