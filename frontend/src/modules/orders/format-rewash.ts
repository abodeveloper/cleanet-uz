import type { RewashCategory } from '@/modules/orders/rewash-categories';

/** Ko‘rsatish uchun: asosiy + qo‘shimcha + izoh. */
export function formatRewashDisplay(
  labels: Record<string, string>,
  opts: {
    category?: string | null;
    extraCategories?: string[] | null;
    note?: string | null;
  },
): string | null {
  const parts: string[] = [];
  if (opts.category) {
    parts.push(labels[opts.category] ?? opts.category);
  }
  for (const extra of opts.extraCategories ?? []) {
    if (extra && extra !== opts.category) {
      parts.push(labels[extra] ?? extra);
    }
  }
  const note = opts.note?.trim();
  if (note) parts.push(note);
  return parts.length ? parts.join(' · ') : null;
}

export function isRewashCategory(v: string): v is RewashCategory {
  return [
    'stain',
    'odor',
    'incomplete',
    'color',
    'damage',
    'measure',
    'packaging',
    'other',
  ].includes(v);
}
