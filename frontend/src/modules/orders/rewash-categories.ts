/**
 * Qayta yuvish sabablari — backend `REWASH_CATEGORIES` ko'zgusi. Faqat YUVISH
 * SIFATI (qayta yuvish uni tuzatadi). «Noto'g'ri o'lcham», «Qadoq»,
 * «Shikast» qayta yuvish sababi emas (o'lcham tuzatiladi, qadoq qayta
 * qadoqlanadi, shikast — alohida masala), «To'liq tozalanmagan» esa noaniq
 * edi. Web va mobil tanlovi SHU ro'yxatdan — yorliqlar lug'atidan emas
 * (unda eski nomlar ham bor).
 */
export const REWASH_CATEGORIES = ['stain', 'dust', 'odor', 'residue', 'color', 'other'] as const;

/** Faqat tarixdagi yozuvlarni o'qish uchun — tanlanmaydi. */
export const LEGACY_REWASH_CATEGORIES = ['incomplete', 'damage', 'measure', 'packaging'] as const;

export type RewashCategory = (typeof REWASH_CATEGORIES)[number];
export type AnyRewashCategory = RewashCategory | (typeof LEGACY_REWASH_CATEGORIES)[number];

export type RewashCategoryPayload = {
  category: RewashCategory;
  extraCategories: RewashCategory[];
  note?: string;
};
