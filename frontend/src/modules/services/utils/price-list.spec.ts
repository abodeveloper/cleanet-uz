import { describe, expect, it } from 'vitest';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { unitPrices, workPrices } from './price-list';

const s = (id: string, over: object = {}) =>
  ({ id, name: id, unitType: 'kg', pricePerUnit: '15000', ...over }) as OrderFormService;
const work = (name: string, price: number, leg = 'delivery', over: object = {}) => ({ id: `${name}${price}`, name, price, leg, ...over });

describe('operator uchun narxlar', () => {
  it('standart, tezkor va joyida narx', () => {
    const service = s('a', { expressPricePerUnit: '19500', onSitePricePerUnit: '18000' });
    expect(unitPrices(service, false)).toEqual({ price: 15000, express: 19500 });
    expect(unitPrices(service, true)).toEqual({ price: 18000, express: null });
    expect(unitPrices(s('b'), false).express).toBeNull();
  });

  it('hamma turda bir xil ish — bitta qator, farqlisi turi bilan', () => {
    const rows = workPrices(
      [
        s('Oddiy', { addons: [work('Ilish', 2000), work('Dazmol', 3000, 'after_wash')] }),
        s('Qalin', { addons: [work('Ilish', 2000), work('Dazmol', 4000, 'after_wash')] }),
      ],
      (x) => x.id,
    );
    expect(rows).toEqual([
      { name: 'Ilish', price: 2000, perPiece: false, only: [] },
      { name: 'Dazmol', price: 3000, perPiece: false, only: ['Oddiy'] },
      { name: 'Dazmol', price: 4000, perPiece: false, only: ['Qalin'] },
    ]);
  });

  it('narx ichidagi ish va hech kim bormaydigan uydagi ish ko‘rinmaydi', () => {
    const one = [s('a', { addons: [work('Ilish', 2000), work('Chang', 0, 'before_wash', { always: true }), work('Yig‘ish', 1, 'pickup', { per: 'piece' })] })];
    expect(workPrices(one, (x) => x.id, ['delivery']).map((r) => [r.name, r.perPiece])).toEqual([['Yig‘ish', true]]);
  });
});
