export type CustomerActiveFilterMode = 'active' | 'inactive' | 'all';

/** Mijozlar ro'yxati: default faqat faol; `all` — hammasi; `false` — nofaol. */
export function resolveCustomerActiveFilter(
  isActive?: string,
): CustomerActiveFilterMode {
  if (isActive === 'false') return 'inactive';
  if (isActive === 'all') return 'all';
  return 'active';
}
