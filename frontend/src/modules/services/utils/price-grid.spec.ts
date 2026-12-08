import { describe, expect, it } from 'vitest';
import type { CatalogService } from '../types/service.types';
import { addPart, cellKey, pricedCells, gridOfServices, gridProblem, partProblem, removePart, removedIds, renamePart, setCell } from './price-grid';

const s = (id: string, variantName: string | null, p: Partial<CatalogService> = {}) =>
  ({ id, name: `x ${id}`, variantName, pricePerUnit: '1000.00', ...p }) as CatalogService;
const names = (parts: { name: string }[]) => parts.map((p) => p.name);

describe('Narxlar: o‘lcham × tur', () => {
  it('eski turlar nomiga qarab o‘lcham yoki tur; aralashi bitta ro‘yxat', () => {
    const size = gridOfServices([s('a', '1 kishilik'), s('b', 'Bolalar uchun')]);
    expect([names(size.sizes), size.hidden]).toEqual([['1 kishilik', 'Bolalar uchun'], { sizes: false, types: true }]);
    const mixed = gridOfServices([s('a', '1 kishilik'), s('b', 'Par')]);
    expect([names(mixed.types), mixed.hidden]).toEqual([['1 kishilik', 'Par'], { sizes: true, types: false }]);
  });

  it('turi yozilmagan ikki xizmat ham ko‘rinadi, hech biri yo‘qolmaydi', () => {
    const rows = [s('a', null), s('b', null)];
    expect(removedIds(gridOfServices(rows), rows)).toEqual([]);
  });

  it('ikkinchi savol ochilsa bor narxlar birinchi nomga o‘tadi', () => {
    const rows = [s('a', '1 kishilik'), s('b', '2 kishilik')];
    let g = addPart(gridOfServices(rows), 'types');
    expect(partProblem(g, 'types', g.types[0])).toBe('required');
    g = renamePart(g, 'types', g.types[0].id, 'Yupqa');
    g = addPart(g, 'types');
    g = renamePart(g, 'types', g.types[1].id, 'Qalin');
    g = setCell(g, cellKey(g.sizes[1], g.types[1]), '3000');
    expect(gridProblem(g)).toBeNull();
    expect(pricedCells(g).map(({ key: _key, ...c }) => c)).toEqual([
      { id: 'a', sizeName: '1 kishilik', typeName: 'Yupqa', pricePerUnit: 1000 },
      { id: 'b', sizeName: '2 kishilik', typeName: 'Yupqa', pricePerUnit: 1000 },
      { id: undefined, sizeName: '2 kishilik', typeName: 'Qalin', pricePerUnit: 3000 },
    ]);
    // Yangi tur olinsa faqat uning narxlari ketadi, oxirgisida savol yopiladi.
    g = removePart(removePart(g, 'types', g.types[1].id), 'types', g.types[0].id);
    expect([g.hidden.types, removedIds(g, rows)]).toEqual([true, []]);
  });

  it('narxi bo‘shagani o‘chadi; takror nom va butunlay bo‘sh jadval saqlanmaydi', () => {
    const rows = [s('a', null, { sizeName: 'Kichik' }), s('b', null, { sizeName: 'Katta' })];
    const g = gridOfServices(rows);
    const cleared = setCell(g, cellKey(g.sizes[0], g.types[0]), '');
    expect(removedIds(cleared, rows)).toEqual(['a']);
    expect(gridProblem(renamePart(g, 'sizes', g.sizes[0].id, 'KATTA '))).toBe('name');
    expect(gridProblem(setCell(cleared, cellKey(g.sizes[1], g.types[0]), '0'))).toBe('price');
  });
});
