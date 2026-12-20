import type { CatalogService } from '../types/service.types';
import type { ServiceAddon } from './service-addons';

/** Kategoriya («Ko‘rpa») va uning turlari — buyum nomi bir xil xizmatlar. */
export type ServiceCategory = {
  key: string;
  name: string;
  kind: string;
  types: CatalogService[];
  /** Hamma turidagi qo'shimchalar (nomi bo'yicha bir martadan). */
  addons: ServiceAddon[];
  /** Turlarda qo'shimcha har xil — kategoriya saqlansa bir xil bo'ladi. */
  addonsMixed: boolean;
};

const norm = (v: string | null | undefined) =>
  (v ?? '')
    .toLowerCase()
    .replace(/['‘’`ʻʼ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function groupServiceCategories(services: CatalogService[]): ServiceCategory[] {
  const groups = new Map<string, CatalogService[]>();
  for (const s of services) groups.set(s.groupKey, [...(groups.get(s.groupKey) ?? []), s]);
  return [...groups].map(([key, types]) => {
    const addons = new Map<string, ServiceAddon>();
    for (const a of types.flatMap((s) => s.addons ?? [])) {
      if (!addons.has(norm(a.name))) addons.set(norm(a.name), a);
    }
    // Faqat joyidagi turda qo'shimcha bo'lmaydi — u farq emas.
    const sets = types
      .filter((s) => s.fulfillmentScope !== 'on_site')
      .map((s) =>
        (s.addons ?? [])
          .map((a) => `${norm(a.name)}:${a.price}${a.per ?? ''}:${a.leg}:${a.always ? 'yes' : a.usual ? 'usual' : 'no'}:${a.pay ?? 0}`)
          .sort()
          .join('|'),
      );
    return {
      key,
      name: types[0].categoryName,
      kind: types[0].categoryKind,
      types,
      addons: [...addons.values()],
      addonsMixed: new Set(sets).size > 1,
    };
  });
}

/** Qidiruv: kategoriya nomi mos kelsa hamma turi, aks holda faqat mos turlari. */
export function filterServiceCategories(
  categories: ServiceCategory[],
  search: string,
  active: '' | 'true' | 'false' | string,
): ServiceCategory[] {
  const q = norm(search);
  return categories
    .map((c) => ({
      ...c,
      types: c.types.filter(
        (s) =>
          (!active || String(s.isActive) === active) &&
          (!q || norm(c.name).includes(q) || norm(s.variantName).includes(q) || norm(s.name).includes(q)),
      ),
    }))
    .filter((c) => c.types.length > 0);
}

/**
 * Turi bo'yicha xato: kategoriyada boshqasi bor bo'lsa turi SHART (aks holda
 * mijoz ikkitasini farqlay olmaydi) va takrorlanmaydi. Tahrirda o'zgarmagan
 * qiymat tekshirilmaydi — turi yozilmagan eski xizmatning narxi saqlanaversin.
 */
export function variantProblem(
  category: ServiceCategory | null,
  form: { sizeName?: string; typeName?: string },
  editing: CatalogService | null,
): 'required' | 'duplicate' | null {
  const variant = [form.sizeName, form.typeName].map((v) => v?.trim()).filter(Boolean).join(', ');
  if (editing && category?.key === editing.groupKey && norm(variant) === norm(editing.variantName)) return null;
  const others = (category?.types ?? []).filter((s) => s.id !== editing?.id);
  if (!others.length) return null;
  if (!norm(variant)) return 'required';
  return others.some((s) => norm(s.variantName) === norm(variant)) ? 'duplicate' : null;
}

/** Shu doirada kerakli ish tarifi yo'q — xodimga haq hisoblanmaydi. */
export function missingWorkerRate(s: {
  fulfillmentScope: string;
  washerRate: string;
  packagerRate: string;
  onSiteWasherRate: string;
}): boolean {
  const none = (v: string) => !(Number(v) > 0);
  return (
    (s.fulfillmentScope !== 'on_site' && (none(s.washerRate) || none(s.packagerRate))) ||
    (s.fulfillmentScope !== 'workshop' && none(s.onSiteWasherRate))
  );
}
