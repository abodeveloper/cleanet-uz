import { describe, expect, it } from 'vitest';
import { itemOf, serviceItems } from './service-items';

const s = (id: string, item: string) => ({ id, name: `${item} yuvish (${id})`, item, kind: null });

describe('xizmat tanlovi — buyum bo‘yicha', () => {
  const items = serviceItems([s('a1', 'Adyol'), s('g1', 'Gilam'), s('a2', 'Adyol'), s('g2', 'gilam')]);
  it('har buyum bir marta, tartibi saqlanadi', () => {
    expect(items.map((i) => [i.name, i.ids])).toEqual([
      ['Adyol', ['a1', 'a2']],
      ['Gilam', ['g1', 'g2']],
    ]);
  });
  it('ilgari aniq turi tanlangan bo‘lsa ham o‘z buyumi ko‘rinadi', () => {
    expect(itemOf(items, 'a2')?.name).toBe('Adyol');
    expect(itemOf(items, null)).toBeUndefined();
    expect(itemOf(items, 'yo‘q')).toBeUndefined();
  });
});
