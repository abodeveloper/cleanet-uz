import { describe, expect, it } from 'vitest';
import type { CatalogService } from '../types/service.types';
import { filterServiceCategories, groupServiceCategories, missingWorkerRate, variantProblem } from './service-categories';

const lay = { id: '1', name: 'Solib berish', price: 2000, leg: 'delivery' as const };
const s = (id: string, variantName: string | null, p: Partial<CatalogService> = {}) =>
  ({
    id, name: `Ko‘rpa yuvish (${variantName})`, groupKey: 'korpa', categoryName: 'Ko‘rpa', categoryKind: 'quilt',
    variantName, fulfillmentScope: 'workshop', isActive: true, addons: [], ...p,
  }) as CatalogService;
const carpet = s('c', null, { name: 'Gilam yuvish', groupKey: 'gilam', categoryName: 'Gilam', categoryKind: 'carpet' });

describe('Kategoriyalar', () => {
  it('turlar yig‘iladi; qo‘shimcha farqi ko‘rinadi, faqat joyidagi tur sanalmaydi', () => {
    const [q] = groupServiceCategories([s('a', '1 kishilik', { addons: [lay] }), s('b', 'qalin'), carpet]);
    expect([q.name, q.types.length, q.addons.length, q.addonsMixed]).toEqual(['Ko‘rpa', 2, 1, true]);
    const [same] = groupServiceCategories([
      s('a', '1', { addons: [lay] }),
      s('b', '2', { addons: [{ ...lay, id: '9' }] }),
      s('c', '3', { fulfillmentScope: 'on_site' }),
    ]);
    expect([same.addons.length, same.addonsMixed]).toEqual([1, false]);
  });

  it('qidiruv: kategoriya nomi — hamma turi, tur nomi — faqat o‘zi', () => {
    const all = groupServiceCategories([s('a', '1 kishilik'), s('b', 'qalin', { isActive: false }), carpet]);
    expect(filterServiceCategories(all, "KO'RPA", '').map((c) => c.types.length)).toEqual([2]);
    expect(filterServiceCategories(all, 'qalin', '')[0].types.map((x) => x.id)).toEqual(['b']);
    expect(filterServiceCategories(all, '', 'true').flatMap((c) => c.types.map((x) => x.id))).toEqual(['a', 'c']);
  });

  it('turi: ikkinchisidan boshlab shart va takrorlanmaydi; eski bo‘sh qiymat saqlanadi', () => {
    const [q] = groupServiceCategories([s('a', null), s('b', 'Qalin')]);
    expect(variantProblem(q, { typeName: '' }, null)).toBe('required');
    expect(variantProblem(q, { typeName: 'qalin ' }, null)).toBe('duplicate');
    expect(variantProblem(q, { typeName: 'yupqa' }, null)).toBeNull();
    expect(variantProblem(q, { typeName: '' }, q.types[0])).toBeNull();
    const [two] = groupServiceCategories([s('a', '2 kishilik, qalin')]);
    expect(variantProblem(two, { sizeName: '2 kishilik', typeName: 'Qalin' }, null)).toBe('duplicate');
    expect(variantProblem(null, { typeName: '' }, null)).toBeNull();
  });

  it('ish haqi doiraga qarab yetishmaydi', () => {
    const r = { washerRate: '5000', packagerRate: '2000', onSiteWasherRate: '0' };
    expect(missingWorkerRate({ ...r, fulfillmentScope: 'workshop' })).toBe(false);
    expect(missingWorkerRate({ ...r, fulfillmentScope: 'both' })).toBe(true);
    expect(missingWorkerRate({ ...r, packagerRate: '0', fulfillmentScope: 'workshop' })).toBe(true);
  });
});
