import { toNumberValue } from '@/lib/number-format';
import type { CatalogService } from '../types/service.types';
import type { ServiceFulfillmentScope } from './fulfillment-scope';
import { cellKey, norm, pricedCells, type PriceGrid } from './price-grid';

export type Rates = { washer: string; packager: string; onSite: string };
export type RateKey = keyof Rates;

/**
 * Shablon va «Narxlar» oynasidagi ishchi haqi. `own` — `cellKey` yoki qator `id` si bo'yicha;
 * tegilmagan katak umumiy haqni oladi: ajratilganda sonlar qayta yozilmasin.
 */
export type TemplateRates = { each: boolean; common: Rates; own: Record<string, Partial<Rates>> };

export const NO_RATES: TemplateRates = { each: false, common: { washer: '', packager: '', onSite: '' }, own: {} };

export const rateKeys = (scope: ServiceFulfillmentScope): RateKey[] => [
  ...(scope === 'on_site' ? [] : (['washer', 'packager'] as const)),
  ...(scope === 'workshop' ? [] : (['onSite'] as const)),
];

/** «Narxlar» oynasida katakning saqlangan haqi va joyi; tegilmagan katak shuni oladi. */
export type SavedRates = Record<string, { scope: ServiceFulfillmentScope; rates: Rates }>;

export const ownRate = (r: TemplateRates, id: string, key: RateKey, saved?: SavedRates) =>
  r.own[id]?.[key] ?? saved?.[id]?.rates[key] ?? r.common[key];

export const setOwnRate = (r: TemplateRates, id: string, key: RateKey, value: string): TemplateRates => ({
  ...r,
  own: { ...r.own, [id]: { ...r.own[id], [key]: value } },
});

/** Serverga: doirada yo'q ishchining haqi — 0. `single` — bitta tur qolgan, tanlov ko'rinmaydi. */
export function rateInput(r: TemplateRates, id: string, scope: ServiceFulfillmentScope, single: boolean) {
  const keys = rateKeys(scope);
  const of = (key: RateKey) =>
    keys.includes(key) ? (toNumberValue(r.each && !single ? ownRate(r, id, key) : r.common[key]) ?? 0) : 0;
  return { washerRate: of('washer'), packagerRate: of('packager'), onSiteWasherRate: of('onSite') };
}

/** Jadvalning hamma juftligi, nomi serverdagi `composeVariant` kabi: «2 kishilik, qalin». */
export const gridPairs = (grid: PriceGrid) =>
  grid.sizes.flatMap((size) =>
    grid.types.map((type) => {
      const [s, t] = [size.name.trim(), type.name.trim()];
      return { id: cellKey(size, type), name: s && t ? `${s}, ${/^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t}` : s || t };
    }),
  );

const text = (v: string | null | undefined) => (Number(v) > 0 ? String(Number(v)) : '');
const ratesOf = (s: CatalogService): Rates => ({
  washer: text(s.washerRate),
  packager: text(s.packagerRate),
  onSite: text(s.onSiteWasherRate),
});

/** Haqi bir xil kategoriya bitta haq bilan ochiladi. Bitta tur — «alohida»: yoniga qo'shilgani uning haqini almashtirmasin. */
export function ratesOfServices(services: CatalogService[]): TemplateRates {
  const common = { ...NO_RATES.common };
  let each = services.length === 1;
  for (const key of ['washer', 'packager', 'onSite'] as const) {
    const values = services.filter((s) => rateKeys(s.fulfillmentScope ?? 'both').includes(key)).map((s) => ratesOf(s)[key]);
    common[key] = values[0] ?? '';
    if (new Set(values).size > 1) each = true;
  }
  return { each, common, own: {} };
}

/** Yangi juftlik o'xshashidan oladi — serverdagi `alike` bilan bir: avval turi, keyin o'lchami. */
export function savedRates(grid: PriceGrid, before: CatalogService[]): SavedRates {
  const same = (a: string, b: string | null | undefined) => Boolean(norm(a) && norm(a) === norm(b));
  return Object.fromEntries(
    grid.sizes.flatMap((size) =>
      grid.types.map((type) => {
        const key = cellKey(size, type);
        const from =
          before.find((s) => s.id === grid.cells[key]?.id) ??
          before.find((s) => same(type.name, s.typeName ?? s.variantName)) ??
          before.find((s) => same(size.name, s.sizeName ?? s.variantName)) ??
          before[0];
        return [key, { scope: from.fulfillmentScope ?? 'both', rates: ratesOf(from) }];
      }),
    ),
  );
}

/** Bor xizmat narxi o'chirilsa ham qatori turadi: qayta yozilayotganda sakramasin. */
export const ratedPairs = (grid: PriceGrid) => {
  const priced = new Set(pricedCells(grid).map((c) => c.key));
  return gridPairs(grid).filter((p) => priced.has(p.id) || grid.cells[p.id]?.id);
};

export type ExtraPriceKey = 'express' | 'onSite';

/** Tezkor — faqat sexda; joyida narxi — faqat ikkala joyda yuvilganda (serverdagi `normalize*Price` bilan bir). */
export const extraPriceKeys = (scope: ServiceFulfillmentScope): ExtraPriceKey[] =>
  scope === 'on_site' ? [] : scope === 'both' ? ['express', 'onSite'] : ['express'];

const FIELD = { washer: 'washerRate', packager: 'packagerRate', onSite: 'onSiteWasherRate' } as const;

/**
 * «Narxlar» so'rovi. Bor xizmatning faqat O'ZGARGAN haqi yuboriladi: rejadagi
 * (ertadan) haqni narx tahriri bosib ketmasin. Yangisiniki — hammasi.
 */
export function ratedCells(grid: PriceGrid, r: TemplateRates, saved: SavedRates) {
  const each = r.each || ratedPairs(grid).length === 1;
  let changed = false;
  let reduced = false;
  const cells = pricedCells(grid).map(({ key, ...cell }) => {
    const rates: Partial<Record<(typeof FIELD)[RateKey], number>> = {};
    for (const k of rateKeys(saved[key].scope)) {
      const next = toNumberValue(each ? ownRate(r, key, k, saved) : r.common[k]) ?? 0;
      const was = Number(saved[key].rates[k]) || 0;
      if (cell.id && next === was) continue;
      rates[FIELD[k]] = next;
      if (!cell.id) continue;
      changed = true;
      if (next < was) reduced = true;
    }
    const extra = Object.fromEntries(
      extraPriceKeys(saved[key].scope).map((k) => [`${k}PricePerUnit`, toNumberValue(grid.cells[key]?.[k] ?? '') ?? null]),
    ) as { expressPricePerUnit?: number | null; onSitePricePerUnit?: number | null };
    return { ...cell, ...extra, ...rates };
  });
  return { cells, changed, reduced };
}
