import { describe, expect, it } from 'vitest';
import type { ServiceTemplate } from '../types/service.types';
import { existingVariants, groupTemplates, rowProblem, syncRows, toggleCategory, type TemplateRow } from './template-categories';

const tpl = (key: string, category: string, scope = 'workshop') =>
  ({ key, category, itemName: 'Gilam', itemKind: 'carpet', unitType: 'sq_meter', scope }) as ServiceTemplate;

describe('Tayyor kategoriyalar', () => {
  it('turlar yig‘iladi, odatiy joyi bilan', () => {
    const groups = groupTemplates([tpl('c.a', 'c'), tpl('c.b', 'c'), tpl('s.v', 's', 'on_site')]);
    expect(groups.map((g) => [g.key, g.types.length, g.scope])).toEqual([['c', 2, 'workshop'], ['s', 1, 'on_site']]);
  });

  it('kategoriya bosilsa hammasi, yana bosilsa — hech biri; boshqalari tegilmaydi', () => {
    const [c] = groupTemplates([tpl('c.a', 'c'), tpl('c.b', 'c')]);
    expect(toggleCategory(['x', 'c.a'], c)).toEqual(['x', 'c.a', 'c.b']);
    expect(toggleCategory(['x', 'c.a', 'c.b'], c)).toEqual(['x']);
  });

  const row = (id: string, variant: string, p: Partial<TemplateRow> = {}): TemplateRow => ({
    id, key: id, category: 'c', own: false, variant, price: '', onSitePrice: '', expressPrice: '', ...p,
  });

  it('orqaga qaytib kelinsa yozilgani qoladi; kategoriya olinsa o‘zining turi ham ketadi', () => {
    const cats = groupTemplates([tpl('c.a', 'c'), tpl('c.b', 'c')]);
    const rows = [row('c.a', 'Kichik', { price: '5000' }), row('own', 'To‘y uchun', { own: true, key: 'c.a' })];
    expect(syncRows(rows, cats, ['c.a', 'c.b']).map((r) => [r.variant, r.price])).toEqual([['Kichik', '5000'], ['', ''], ['To‘y uchun', '']]);
    expect(syncRows(rows, cats, [])).toEqual([]);
  });

  it('turi: yolg‘izida ixtiyoriy, aks holda shart; korxonadagisi bilan ham takrorlanmaydi', () => {
    const a = row('1', '');
    expect(rowProblem(a, [a], [])).toBeNull();
    expect(rowProblem(a, [a, row('2', 'Qalin')], [])).toBe('required');
    expect(rowProblem(a, [a], [null])).toBe('required');
    const b = row('1', "To'y uchun");
    expect(rowProblem(b, [b], existingVariants([{ name: 'KO‘RPA', types: [{ variantName: 'to‘y  uchun' }] }], "Ko'rpa"))).toBe('duplicate');
  });
});
