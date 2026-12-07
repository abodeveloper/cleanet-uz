/**
 * Hisoblagichdan buyurtma formasiga — tanlangan buyumlar, soni va
 * o'lchamlari. Bitta SPA ichida, xotirada (URL'ga sig'maydi, saqlash shart
 * emas): forma ochilganda bir marta olinadi.
 */
export type CalcDraft = {
  serviceIds: string[];
  sizes: Record<string, { w: string; l: string }[]>;
  counts: Record<string, string>;
  /**
   * AI suhbatidan (brauzerdagi Kabinet, 2026-12-07): mijoz aytgan tur, kun
   * va izoh (uning o'z so'zlari) — forma shular bilan ochiladi, mijoz
   * tekshirib yuboradi. Hisoblagichdan kelganda bo'sh.
   */
  mode?: 'workshop' | 'on_site' | null;
  when?: 'today' | 'tomorrow' | 'agree';
  comment?: string | null;
  express?: boolean;
  /** Xizmat id → belgilangan qo'shimchalar. */
  addons?: Record<string, string[]>;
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
