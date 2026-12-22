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
      const label = labels[extra] ?? extra;
      parts.push(parts.length ? label.charAt(0).toLowerCase() + label.slice(1) : label);
    }
  }
  const note = opts.note?.trim();
  // Sabablar vergul bilan, izoh — ikki nuqtadan keyin: xodim yozgan erkin
  // matn sabablar ro'yxatiga qo'shilib ketmasin.
  return [parts.join(', '), note].filter(Boolean).join(': ') || null;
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
