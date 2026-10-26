/**
 * Yetkazish reysi tartibi — sof qoidalar.
 *
 * Haydovchi bir reysda bir nechta buyurtmani mashinaga oladi. Tartib
 * bo‘lmasa «Taxminan qoldi» ham, navbat kartasi ham chalkashadi.
 * `delivery_stop_rank`: 1 = birinchi manzil; NULL = hali tanlanmagan.
 */

/** Ranksizlar ro‘yxat oxirida (solishtirish uchun). */
export const DELIVERY_STOP_RANK_LAST = 1_000_000;

export function effectiveDeliveryStopRank(
  rank: number | null | undefined,
): number {
  return rank == null || rank < 1 ? DELIVERY_STOP_RANK_LAST : rank;
}

/** Shu buyurtma haydovchining KEYINGI manzilimi? */
export function isNextDeliveryStop(
  thisRank: number | null | undefined,
  siblingRanks: Array<number | null | undefined>,
): boolean {
  const mine = effectiveDeliveryStopRank(thisRank);
  for (const r of siblingRanks) {
    if (effectiveDeliveryStopRank(r) < mine) return false;
  }
  return true;
}

/**
 * Ro‘yxatni 1…n qilib qayta indekslash (bo‘sh/takrorlarni tozalaydi).
 * Kirish tartibi — yangi reys tartibi.
 */
export function reindexDeliveryStops(
  orderIds: string[],
): Array<{ orderId: string; rank: number }> {
  const seen = new Set<string>();
  const out: Array<{ orderId: string; rank: number }> = [];
  for (const id of orderIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ orderId: id, rank: out.length + 1 });
  }
  return out;
}

/** Yangi yuk uchun keyingi bo‘sh o‘rin (mavjud max + 1). */
export function nextDeliveryStopRank(
  existing: Array<number | null | undefined>,
): number {
  let max = 0;
  for (const r of existing) {
    if (r != null && r > max) max = r;
  }
  return max + 1;
}

/**
 * Ikki qo‘shni o‘rinni almashtirish (yuqoriga/pastga).
 * `orderedIds` — joriy ko‘rinish (1-dan n-gacha).
 */
export function moveDeliveryStop(
  orderedIds: string[],
  orderId: string,
  direction: 'up' | 'down',
): string[] | null {
  const i = orderedIds.indexOf(orderId);
  if (i < 0) return null;
  const j = direction === 'up' ? i - 1 : i + 1;
  if (j < 0 || j >= orderedIds.length) return null;
  const next = orderedIds.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/**
 * Sudrab tartiblash — `fromIndex` dagi element `toIndex` o‘rniga qo‘yiladi.
 * Indekslar joriy ro‘yxat bo‘yicha (0…n-1).
 */
export function reorderDeliveryStopsByIndex(
  orderedIds: string[],
  fromIndex: number,
  toIndex: number,
): string[] | null {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= orderedIds.length ||
    toIndex >= orderedIds.length ||
    fromIndex === toIndex
  ) {
    return null;
  }
  const next = orderedIds.slice();
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}
