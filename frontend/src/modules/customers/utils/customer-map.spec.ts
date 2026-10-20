import { describe, expect, it } from 'vitest';
import { clusterByGrid, clusterTone, customerMapTone } from './customer-map';

describe('customerMapTone', () => {
  it('qarz ochiq buyurtmadan ustun', () => {
    expect(customerMapTone({ debtBalance: 1000, openOrders: 2 })).toBe('debt');
  });
  it('ochiq buyurtma', () => {
    expect(customerMapTone({ debtBalance: 0, openOrders: 1 })).toBe('open');
  });
  it('oddiy mijoz', () => {
    expect(customerMapTone({ debtBalance: 0, openOrders: 0 })).toBe('idle');
  });
});

describe('clusterTone', () => {
  it('bitta qarzdor butun guruhni bo‘yaydi', () => {
    expect(
      clusterTone([
        { debtBalance: 0, openOrders: 0 },
        { debtBalance: 0, openOrders: 3 },
        { debtBalance: 500, openOrders: 0 },
      ]),
    ).toBe('debt');
  });
  it('qarzsiz, ochiq buyurtmali', () => {
    expect(
      clusterTone([
        { debtBalance: 0, openOrders: 0 },
        { debtBalance: 0, openOrders: 1 },
      ]),
    ).toBe('open');
  });
});

describe('clusterByGrid', () => {
  it('bitta katakdagilar bitta guruh, markaz — o‘rtacha', () => {
    const clusters = clusterByGrid(
      [
        { item: 'a', x: 10, y: 10 },
        { item: 'b', x: 30, y: 50 },
        { item: 'c', x: 200, y: 200 },
      ],
      60,
    );
    expect(clusters).toHaveLength(2);
    const ab = clusters.find((c) => c.items.length === 2)!;
    expect(ab.items).toEqual(['a', 'b']);
    expect(ab.x).toBe(20);
    expect(ab.y).toBe(30);
  });

  it('bo‘sh ro‘yxat', () => {
    expect(clusterByGrid([], 60)).toEqual([]);
  });
});
