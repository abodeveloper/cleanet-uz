import type { ServiceTemplate } from '../types/service.types';

/** Tayyor kategoriya va uning hali qo'shilmagan turlari. */
export type TemplateCategory = {
  key: string;
  name: string;
  kind: string;
  unitType: ServiceTemplate['unitType'];
  /** Oldindan belgilangan javob — rahbar narx qadamida o'zgartiradi. */
  scope: ServiceTemplate['scope'];
  types: ServiceTemplate[];
  /** O'lcham × tur: hammasi birga belgilanadi, keraksizining narxi bo'sh qoladi. */
  grid: boolean;
};

export function groupTemplates(templates: ServiceTemplate[]): TemplateCategory[] {
  const out = new Map<string, TemplateCategory>();
  for (const t of templates) {
    const c = out.get(t.category);
    if (c) c.types.push(t);
    else
      out.set(t.category, {
        key: t.category,
        name: t.itemName,
        kind: t.itemKind,
        unitType: t.unitType,
        scope: t.scope,
        types: [t],
        grid: Boolean(t.grid),
      });
  }
  return [...out.values()];
}

/** Kategoriya bosilsa: hammasi belgilangan bo'lsa olib tashlanadi, aks holda hammasi belgilanadi. */
export function toggleCategory(picked: string[], category: TemplateCategory): string[] {
  const keys = category.types.map((t) => t.key);
  const rest = picked.filter((k) => !keys.includes(k));
  return keys.every((k) => picked.includes(k)) ? rest : [...rest, ...keys];
}

/** Narx qadamidagi qator: shablon turi yoki rahbarning o'ziniki. */
export type TemplateRow = {
  id: string;
  /** Shablon turi kaliti; o'zinikida — shu kategoriyaning birinchi turi. */
  key: string;
  category: string;
  own: boolean;
  variant: string;
  price: string;
  onSitePrice: string;
  expressPrice: string;
};

/**
 * Belgilanganlardan qatorlar. Orqaga qaytib kelinganda yozilgan nom va narx
 * saqlanadi; kategoriyadan hech narsa qolmasa o'zining turlari ham ketadi.
 */
export function syncRows(rows: TemplateRow[], categories: TemplateCategory[], picked: string[]): TemplateRow[] {
  return categories.flatMap((c) => {
    if (c.grid) return [];
    const fromTemplate = c.types
      .filter((t) => picked.includes(t.key))
      .map(
        (t) =>
          rows.find((r) => !r.own && r.key === t.key) ?? {
            id: t.key,
            key: t.key,
            category: c.key,
            own: false,
            variant: t.variantName ?? '',
            price: '',
            onSitePrice: '',
            expressPrice: '',
          },
      );
    return fromTemplate.length ? [...fromTemplate, ...rows.filter((r) => r.own && r.category === c.key)] : [];
  });
}

const norm = (v: string | null | undefined) =>
  (v ?? '')
    .toLowerCase()
    .replace(/['‘’`ʻʼ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Tur nomidagi xato. `existing` — korxonada shu kategoriyada bor turlar:
 * ular bilan ham takrorlanmasin (server baribir hammasini rad etadi).
 */
export function rowProblem(
  row: TemplateRow,
  siblings: TemplateRow[],
  existing: (string | null | undefined)[],
): 'required' | 'duplicate' | null {
  const others = [...siblings.filter((r) => r.id !== row.id).map((r) => r.variant), ...existing];
  if (!norm(row.variant)) return others.length ? 'required' : null;
  return others.some((v) => norm(v) === norm(row.variant)) ? 'duplicate' : null;
}

/** Korxonada shu nomli kategoriyaning turlari. */
export function existingVariants(
  categories: { name: string; types: { variantName?: string | null }[] }[],
  name: string,
): (string | null | undefined)[] {
  return categories.find((c) => norm(c.name) === norm(name))?.types.map((s) => s.variantName) ?? [];
}
