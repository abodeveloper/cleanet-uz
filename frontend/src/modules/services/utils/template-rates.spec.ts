import { describe, expect, it } from 'vitest';
import type { CatalogService } from '../types/service.types';
import { addPart, buildGrid, gridOfServices, pricedCells, removePart, renamePart, setCell } from './price-grid';
import { gridPairs, NO_RATES, ownRate, ratedCells, ratedPairs, rateInput, ratesOfServices, savedRates, setOwnRate } from './template-rates';

const common = { ...NO_RATES, common: { washer: '5000', packager: '2000', onSite: '9000' } };

describe('shablondagi ishchi haqi', () => {
  it('bir xil: hammasi umumiy haqni oladi, doirada yo‘q ishchi — 0', () => {
    const r = setOwnRate(common, 'a', 'washer', '8000');
    expect(rateInput(r, 'a', 'workshop', false)).toEqual({ washerRate: 5000, packagerRate: 2000, onSiteWasherRate: 0 });
    expect(rateInput(r, 'a', 'on_site', false)).toEqual({ washerRate: 0, packagerRate: 0, onSiteWasherRate: 9000 });
  });

  it('alohida: yozilgani o‘ziniki, tegilmagani umumiy, o‘chirilgani 0', () => {
    let r = setOwnRate({ ...common, each: true }, 'a', 'washer', '8000');
    r = setOwnRate(r, 'b', 'washer', '');
    expect(rateInput(r, 'a', 'workshop', false)).toEqual({ washerRate: 8000, packagerRate: 2000, onSiteWasherRate: 0 });
    expect(ownRate(r, 'b', 'washer')).toBe('');
    expect(rateInput(r, 'b', 'workshop', false).washerRate).toBe(0);
    expect(rateInput(r, 'c', 'workshop', false).washerRate).toBe(5000);
  });

  it('bitta tur qolsa ekrandagi umumiy haq yoziladi', () => {
    const r = setOwnRate({ ...common, each: true }, 'a', 'washer', '8000');
    expect(rateInput(r, 'a', 'workshop', true).washerRate).toBe(5000);
  });

  it('juftlik kaliti narx katagining kaliti bilan bir', () => {
    const grid = buildGrid([
      { size: '1 kishilik', type: 'Yupqa', price: '' },
      { size: '1 kishilik', type: 'Qalin', price: '' },
    ]);
    const thick = gridPairs(grid)[1];
    expect(thick.name).toBe('1 kishilik, qalin');
    expect(pricedCells(setCell(grid, thick.id, '40000')).map((c) => [c.key, c.typeName])).toEqual([[thick.id, 'Qalin']]);
  });
});

describe('«Narxlar» oynasidagi ishchi haqi', () => {
  const svc = (id: string, sizeName: string, washerRate: string, o: Partial<CatalogService> = {}) =>
    ({ id, name: id, sizeName, typeName: null, variantName: sizeName, pricePerUnit: '100', washerRate, packagerRate: '2000.00', onSiteWasherRate: '0', fulfillmentScope: 'workshop', ...o }) as CatalogService;
  const run = (before: CatalogService[], grid = gridOfServices(before), rates = ratesOfServices(before)) =>
    ratedCells(grid, rates, savedRates(grid, before));

  it('tegilmasa haq yuborilmaydi — har xil bo‘lsa ham', () => {
    for (const second of ['5000.00', '8000.00']) {
      const res = run([svc('a', 'Kichik', '5000.00'), svc('b', 'Katta', second)]);
      expect(res).toMatchObject({ changed: false, reduced: false });
      expect(res.cells.every((c) => !('washerRate' in c) && !('packagerRate' in c))).toBe(true);
    }
  });

  it('bir xil haq o‘zgarsa hammasiga; doirasiga kirmagan haq yuborilmaydi', () => {
    const before = [svc('a', 'Kichik', '5000'), svc('b', 'Joyida', '0', { fulfillmentScope: 'on_site', onSiteWasherRate: '9000' })];
    const r = ratesOfServices(before);
    expect(r.each).toBe(false);
    const { cells, reduced } = run(before, undefined, { ...r, common: { ...r.common, washer: '4000' } });
    expect(cells[0]).toMatchObject({ id: 'a', washerRate: 4000 });
    expect(cells[1]).not.toHaveProperty('washerRate');
    expect(cells[1]).not.toHaveProperty('onSiteWasherRate');
    expect(reduced).toBe(true);
  });

  it('yangi juftlik o‘xshash turning haqini oladi va o‘zgarish hisoblanmaydi', () => {
    const before = [svc('a', 'Kichik', '5000'), svc('b', 'Katta', '8000')];
    let grid = addPart(gridOfServices(before), 'types');
    grid = addPart(renamePart(grid, 'types', grid.types[0].id, 'Yupqa'), 'types');
    grid = renamePart(grid, 'types', grid.types[1].id, 'Qalin');
    const pair = gridPairs(grid).find((p) => p.name === 'Katta, qalin')!;
    expect(ratedPairs(grid)).toHaveLength(2);
    grid = setCell(grid, pair.id, '300');
    const { cells, changed } = run(before, grid);
    expect(cells.find((c) => !c.id)).toMatchObject({ washerRate: 8000, packagerRate: 2000 });
    expect(changed).toBe(false);
  });

  it('tezkor va joyida narxi joyiga qarab; bo‘shi — null', () => {
    const before = [
      svc('a', 'Sex', '0', { expressPricePerUnit: '150.00' }),
      svc('b', 'Ikkala', '0', { fulfillmentScope: 'both', onSitePricePerUnit: '120' }),
      svc('c', 'Joyida', '0', { fulfillmentScope: 'on_site' }),
    ];
    const { cells } = run(before);
    expect(cells[0]).toMatchObject({ expressPricePerUnit: 150 });
    expect(cells[0]).not.toHaveProperty('onSitePricePerUnit');
    expect(cells[1]).toMatchObject({ expressPricePerUnit: null, onSitePricePerUnit: 120 });
    expect(cells[2]).not.toHaveProperty('expressPricePerUnit');
    const grid = gridOfServices(before);
    expect(run(before, setCell(grid, ratedPairs(grid)[0].id, '', 'express')).cells[0].expressPricePerUnit).toBeNull();
  });

  it('bitta tur qolsa o‘z haqi saqlanadi', () => {
    const before = [svc('a', 'Kichik', '5000'), svc('b', 'Katta', '8000')];
    const grid = gridOfServices(before);
    const { cells, changed } = run(before, removePart(grid, 'sizes', grid.sizes[0].id), { ...ratesOfServices(before), each: false });
    expect(cells.map((c) => c.id)).toEqual(['b']);
    expect(changed).toBe(false);
  });
});
