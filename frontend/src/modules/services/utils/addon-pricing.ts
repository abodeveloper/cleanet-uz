/**
 * Qo'shimcha ishlar hisobi — server `addon-pricing.util.ts` bilan bir xil:
 * `included` — ish yuvish narxining ichida, `separate` — o'z qatorida. Yo'q
 * (`null`) — «ichida» (eski buyurtma ham).
 */
export type AddonPricing = {
  mode: 'included' | 'separate';
  discount: boolean;
  staffPercent: boolean;
};

export const DEFAULT_ADDON_PRICING: AddonPricing = { mode: 'included', discount: false, staffPercent: false };

/** Foizli chegirma olinadigan summa (server `discountBaseOf`). */
export function discountBaseOf(
  subtotal: number,
  worksAmount: string | number | null | undefined,
  pricing: AddonPricing | null | undefined,
): number {
  return pricing?.mode === 'separate' && !pricing.discount
    ? Math.max(0, subtotal - (Number(worksAmount) || 0))
    : subtotal;
}
