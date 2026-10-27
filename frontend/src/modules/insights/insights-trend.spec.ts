import { describe, expect, it } from 'vitest';
import { sparkSeries, trendPoints } from './insights-trend';
import type { InsightDay } from './types';

const day = (d: string, o: Partial<InsightDay> = {}): InsightDay => ({
  day: d,
  revenue: 100,
  ordersCreated: 10,
  ordersCompleted: 8,
  ordersCancelled: 1,
  promisedCompleted: 4,
  onTimeCompleted: 3,
  itemsWashed: 0,
  rewashItems: 0,
  ...o,
});

describe('«Tahlil» grafiklari', () => {
  const days = [
    day('2026-10-25'),
    day('2026-10-26', { ordersCreated: 12 }),
    day('2026-10-27', { ordersCreated: 2 }),
  ];
  const prev = [
    day('2026-10-22', { ordersCreated: 7 }),
    day('2026-10-23'),
    day('2026-10-24'),
  ];

  it('bugun (tugamagan kun) haqiqat chizig‘iga kirmaydi', () => {
    const p = trendPoints(days, prev, 'ordersCreated', '2026-10-27');
    expect(p.map((x) => x.day)).toEqual(['2026-10-25', '2026-10-26']);
    expect(p[0]).toMatchObject({ actual: 10, previous: 7 });
  });

  it('prognoz bugundan boshlanadi va haqiqatga ulanadi', () => {
    const p = trendPoints(days, prev, 'ordersCreated', '2026-10-27', {
      metric: 'ordersCreated',
      week: { value: 0, low: 0, high: 0 },
      month: { value: 0, low: 0, high: 0 },
      lastWeek: 0,
      lastMonth: 0,
      daily: Array.from({ length: 30 }, () => ({
        value: 11,
        low: 8,
        high: 14,
      })),
    });
    expect(p).toHaveLength(2 + 7);
    expect(p[1]).toMatchObject({ actual: 12, forecast: 12 });
    expect(p[2]).toMatchObject({
      day: '2026-10-27',
      actual: null,
      forecast: 11,
      band: [8, 14],
    });
  });

  it('eski server javobi (kunlarsiz) — yiqilmaydi, bo‘sh', () => {
    expect(
      trendPoints(undefined, undefined, 'ordersCreated', '2026-10-27'),
    ).toEqual([]);
    expect(
      trendPoints(days, undefined, 'ordersCreated', '2026-10-27')[0].previous,
    ).toBeNull();
    expect(sparkSeries(undefined, 'revenue', '2026-10-27')).toEqual([]);
  });

  it('foizda namunasiz kun chizilmaydi (0 emas)', () => {
    expect(sparkSeries(days, 'rewash', '2026-10-27')).toEqual([null, null]);
    expect(sparkSeries(days, 'onTime', '2026-10-27')).toEqual([75, 75]);
  });
});
