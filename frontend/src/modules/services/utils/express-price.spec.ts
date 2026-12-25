import { describe, expect, it } from 'vitest';
import { expressUnitPrice, fillExpress } from './express-price';

describe('tezkor narx', () => {
  it('kiritilmagan yoki standartga teng bo‘lsa — yo‘q', () => {
    const of = (expressPricePerUnit: string | null) => expressUnitPrice({ pricePerUnit: '15000.00', expressPricePerUnit });
    expect([of('19500.00'), of(null), of(''), of('15000')]).toEqual([19500, null, null, null]);
    expect(expressUnitPrice({ pricePerUnit: '0', expressPricePerUnit: '100' })).toBeNull();
  });

  it('foiz bilan faqat bo‘sh kataklar to‘ladi, narxsizi tegilmaydi', () => {
    const rows = [
      { id: 'a', price: '15000', express: '' },
      { id: 'b', price: '15000', express: '18000' },
      { id: 'c', price: '' },
      { id: 'd', price: '333.00' },
    ];
    expect(fillExpress(rows, '30')).toEqual({ a: '19500', d: '433' });
    expect([fillExpress(rows, ''), fillExpress(rows, '0')]).toEqual([{}, {}]);
  });

  it('foiz o‘zgarsa yordamchi yozgani yangilanadi, keyin qo‘lda o‘zgartirilgani — yo‘q', () => {
    const filled = { a: '19500', b: '19500' };
    const rows = [
      { id: 'a', price: '15000', express: '19500' },
      { id: 'b', price: '15000', express: '20000' },
    ];
    expect(fillExpress(rows, '20', filled)).toEqual({ a: '18000' });
    expect(fillExpress(rows, '30', filled)).toEqual({});
  });
});
