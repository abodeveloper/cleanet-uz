import { describe, expect, it } from 'vitest';
import type { CustomerAppCatalogService } from '@/modules/customer-app';
import { estimateOf, offersExpress, priceOf, rateOf } from './order-type';

const carpet = {
  id: 'c', name: 'Gilam', price: '11 000 so‘m/m²', rate: 11000,
  expressPrice: '16 000 so‘m/m²', expressRate: 16000, unit: 'sq_meter',
} as CustomerAppCatalogService;
const quilt = { id: 'q', name: 'Ko‘rpa', price: '40 000 so‘m', rate: 40000, unit: 'piece' } as CustomerAppCatalogService;

describe('Standart / Tezkor', () => {
  it('faqat sexda va tezkor narxi bor xizmat tanlanganda so‘raladi', () => {
    expect(offersExpress('workshop', [carpet, quilt])).toBe(true);
    expect(offersExpress('workshop', [quilt])).toBe(false);
    expect(offersExpress('workshop', [])).toBe(false);
    expect(offersExpress('on_site', [carpet])).toBe(false);
    expect(offersExpress(null, [carpet])).toBe(false);
  });

  it('tezkor narxi yo‘q xizmat standart narxda qoladi', () => {
    expect(rateOf(carpet, 'express')).toBe(16000);
    expect(rateOf(carpet, 'standard')).toBe(11000);
    expect(rateOf(quilt, 'express')).toBe(40000);
    const laid = { ...carpet, addons: [{ id: 'lay', name: 'Solib berish', rate: 2000, price: '' }] };
    expect(rateOf(laid, 'express', ['lay', 'yo‘q'])).toBe(18000);
    expect(rateOf(laid, 'standard')).toBe(11000);
    expect(priceOf(quilt, 'express')).toBe('40 000 so‘m');
  });

  it('donasiga ish taxminda gilamlar soniga, o‘lchovga emas', () => {
    const addons = [{ id: 'lay', name: 'Solib berish', rate: 10000, price: '', per: 'piece' as const }];
    expect(estimateOf({ ...carpet, addons }, 'standard', ['lay'], 12, 2)).toBe(152000);
    expect(estimateOf({ ...carpet, addons }, 'standard', [], 12, 2)).toBe(132000);
  });
});
