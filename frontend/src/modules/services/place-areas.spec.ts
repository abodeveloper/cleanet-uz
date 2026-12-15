import { describe, expect, it } from 'vitest';
import { intakeAreaItemNames, type PlaceAreaRow, type PlaceAreasOverview } from './place-areas';
import type { WashLinesOverview } from './wash-lines';

const area = (id: string, lineIds: string[], extra: Partial<PlaceAreaRow> = {}): PlaceAreaRow => ({
  id,
  name: id,
  mode: 'required',
  layout: { mode: 'linear', rows: 3, columns: 1 },
  isDefault: id === 'default',
  active: true,
  lineIds,
  ...extra,
});
const places = (intake: PlaceAreaRow[]): PlaceAreasOverview => ({
  stages: { intake, drying: [], rack: [] },
  lines: [],
});
const lines: WashLinesOverview = {
  lines: [
    { id: 'rotor', name: 'Rotor' },
    { id: 'soft', name: 'Nozik' },
  ],
  categories: [
    { key: 'carpet', name: 'Gilam', kind: 'carpet', lineId: 'rotor' },
    { key: 'curtain', name: 'Parda', kind: 'curtain', lineId: 'soft' },
    { key: 'toy', name: 'O‘yinchoq', kind: 'toy', lineId: null },
  ],
  works: [],
  workers: [],
};

describe('intakeAreaItemNames', () => {
  const common = area('default', ['rotor']);
  const soft = area('soft-area', ['soft']);

  it('joyni tanlagan bo‘limning buyumlari — gilam nozik joyda chiqmaydi', () => {
    expect(intakeAreaItemNames(places([common, soft]), lines, soft)).toEqual(['Parda']);
  });

  it('«Umumiy»da o‘z bo‘limlari va bo‘limsiz buyumlar', () => {
    expect(intakeAreaItemNames(places([common, soft]), lines, common)).toEqual(['Gilam', 'O‘yinchoq']);
  });

  it('o‘chirib qo‘yilgan joyning buyumlari «Umumiy»ga tushadi', () => {
    const off = { ...soft, active: false };
    expect(intakeAreaItemNames(places([common, off]), lines, common)).toEqual(['Gilam', 'Parda', 'O‘yinchoq']);
  });

  it('yangi yoki hech bir bo‘lim tanlamagan joyda — hammasi', () => {
    const all = ['Gilam', 'Parda', 'O‘yinchoq'];
    expect(intakeAreaItemNames(places([common]), lines, null)).toEqual(all);
    expect(intakeAreaItemNames(places([common]), lines, area('new', []))).toEqual(all);
  });
});
