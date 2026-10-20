import { describe, expect, it } from 'vitest';
import {
  clusterByGrid,
  clusterHasDebt,
  countDistanceBands,
  customerMapTone,
  distanceBand,
  distanceMeters,
} from './customer-map';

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

describe('clusterHasDebt', () => {
  it('bitta qarzdor yetarli', () => {
    expect(clusterHasDebt([{ debtBalance: 0 }, { debtBalance: 500 }])).toBe(true);
  });
  it('qarzsiz guruh', () => {
    expect(clusterHasDebt([{ debtBalance: 0 }, { debtBalance: 0 }])).toBe(false);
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

describe('distanceMeters', () => {
  it('bir xil nuqta — 0', () => {
    expect(distanceMeters({ lat: 41.3, lng: 69.2 }, { lat: 41.3, lng: 69.2 })).toBe(0);
  });
  it('Toshkent ichida ~ to‘g‘ri tartib', () => {
    // 0.01° kenglik ≈ 1.11 km
    const d = distanceMeters({ lat: 41.3, lng: 69.2 }, { lat: 41.31, lng: 69.2 });
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1125);
  });
});

describe('distanceBand', () => {
  it('chegaralar ichkariga kiradi', () => {
    expect(distanceBand(3000)).toBe('near');
    expect(distanceBand(3001)).toBe('mid');
    expect(distanceBand(10_000)).toBe('mid');
    expect(distanceBand(10_001)).toBe('far');
  });
  it('sanash', () => {
    const origin = { lat: 41.3, lng: 69.2 };
    expect(
      countDistanceBands(
        [origin, { lat: 41.35, lng: 69.2 }, { lat: 41.5, lng: 69.2 }],
        origin,
      ),
    ).toEqual({ near: 1, mid: 1, far: 1 });
  });
});
