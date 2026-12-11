/**
 * «Qo'shimcha ishlar hisobi» — korxona tanlaydi (egasi, 2026-12-11: «kimdir
 * ichida hisoblaydi, kimdir alohida»):
 * - `included` — ish yuvish narxining ichida: mijoz bitta narx ko'radi,
 *   chegirma va xodim foizi umumiy summadan;
 * - `separate` — ish o'z qatorida; foizli chegirma va xodim foizi standart
 *   holda faqat yuvishdan, ikkalasi alohida yoqiladi.
 *
 * Buyurtma OCHILGAN paytdagi tanlov unga muzlatiladi (`orders.addon_pricing`),
 * `NULL` = `included` — shu sabab eski buyurtmalar ko'chirilmadi va sozlama
 * o'zgarganda mijozga aytilgan summa sakramaydi.
 */
export type AddonPricing = {
  mode: 'included' | 'separate';
  /** Foizli chegirma va foizli aksiya ishlarga ham tegsin. */
  discount: boolean;
  /** Xodim foizi (haydovchi, operator) ishlardan ham hisoblansin. */
  staffPercent: boolean;
};

export function normalizeAddonPricing(raw: unknown): AddonPricing {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  return {
    mode: v.mode === 'separate' ? 'separate' : 'included',
    discount: v.discount === true,
    staffPercent: v.staffPercent === true,
  };
}

/** Yangi buyurtmaga muzlatiladigan qiymat. */
export function freezeAddonPricing(company: unknown): AddonPricing | null {
  const pricing = normalizeAddonPricing(company);
  return pricing.mode === 'separate' ? pricing : null;
}

export const isSeparateAddons = (
  pricing: AddonPricing | null | undefined,
): boolean => pricing?.mode === 'separate';

/** Foizli chegirma qaysi summadan olinadi. */
export function discountBaseOf(
  subtotal: number,
  works: number,
  pricing: AddonPricing | null | undefined,
): number {
  return isSeparateAddons(pricing) && !pricing!.discount
    ? Math.max(0, subtotal - works)
    : subtotal;
}

/** Xodim foizi ishsiz summadan hisoblanadimi. */
export const staffPercentSkipsWorks = (
  pricing: AddonPricing | null | undefined,
): boolean => isSeparateAddons(pricing) && !pricing!.staffPercent;

export type DiscountBaseFields = {
  subtotalAmount: string | number | null;
  addonsAmount?: string | number | null;
  addonPricing?: AddonPricing | null;
};

/** Saqlangan buyurtmadan: foizli chegirma olinadigan summa. */
export const orderDiscountBase = (order: DiscountBaseFields): number =>
  discountBaseOf(
    Number(order.subtotalAmount) || 0,
    Number(order.addonsAmount) || 0,
    order.addonPricing,
  );
