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
