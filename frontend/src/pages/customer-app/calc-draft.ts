/**
 * Hisoblagichdan buyurtma formasiga — tanlangan buyumlar, soni va
 * o'lchamlari. Bitta SPA ichida, xotirada (URL'ga sig'maydi, saqlash shart
 * emas): forma ochilganda bir marta olinadi.
 */
export type CalcDraft = {
  serviceIds: string[];
  sizes: Record<string, { w: string; l: string }[]>;
  counts: Record<string, string>;
};

let draft: CalcDraft | null = null;

export function putCalcDraft(next: CalcDraft): void {
  draft = next;
}

/** Bir marta — ikkinchi chaqiruvda `null`. */
export function takeCalcDraft(): CalcDraft | null {
  const d = draft;
  draft = null;
  return d;
}
