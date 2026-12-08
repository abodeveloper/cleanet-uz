import { describe, expect, it } from 'vitest';
import { buildGrid, pricedCells, setCell } from './price-grid';
import { gridPairs, NO_RATES, ownRate, rateInput, setOwnRate } from './template-rates';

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
