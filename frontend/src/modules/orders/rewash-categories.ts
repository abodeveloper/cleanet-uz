/** Qayta yuvish asosiy/qo‘shimcha kategoriyalari (backend RewashCategory). */
export const REWASH_CATEGORIES = [
  'stain',
  'odor',
  'incomplete',
  'color',
  'damage',
  'measure',
  'packaging',
  'other',
] as const;

export type RewashCategory = (typeof REWASH_CATEGORIES)[number];

export type RewashCategoryPayload = {
  category: RewashCategory;
  extraCategories: RewashCategory[];
  note?: string;
};
