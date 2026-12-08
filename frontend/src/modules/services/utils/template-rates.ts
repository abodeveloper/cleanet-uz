import { toNumberValue } from '@/lib/number-format';
import type { ServiceFulfillmentScope } from './fulfillment-scope';
import { cellKey, type PriceGrid } from './price-grid';

export type Rates = { washer: string; packager: string; onSite: string };
export type RateKey = keyof Rates;

/**
 * Shablon oynasidagi ishchi haqi. `own` — `cellKey` yoki qator `id` si bo'yicha;
 * tegilmagan katak umumiy haqni oladi: ajratilganda sonlar qayta yozilmasin.
 */
export type TemplateRates = { each: boolean; common: Rates; own: Record<string, Partial<Rates>> };

export const NO_RATES: TemplateRates = { each: false, common: { washer: '', packager: '', onSite: '' }, own: {} };

export const rateKeys = (scope: ServiceFulfillmentScope): RateKey[] => [
  ...(scope === 'on_site' ? [] : (['washer', 'packager'] as const)),
  ...(scope === 'workshop' ? [] : (['onSite'] as const)),
];

export const ownRate = (r: TemplateRates, id: string, key: RateKey) => r.own[id]?.[key] ?? r.common[key];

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
