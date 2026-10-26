import {
  anomalyFinding,
  detectAnomaly,
  median,
  weekdayUz,
} from './anomaly-rules';
import { emptyDay, enumerateDays } from './business-stats-rules';

/** 8 hafta + 1 kun; `perWeekday(i)` — har kun qiymati, oxirgisi `last`. */
function series(
  value: (i: number) => number,
  last: number,
  key: 'ordersCreated' | 'ordersCancelled' = 'ordersCreated',
) {
  const days = enumerateDays('2026-08-31', '2026-10-26');
  return days.map((d, i) => ({
    ...emptyDay(d),
    [key]: i === days.length - 1 ? last : value(i),
  }));
}

describe('g‘ayrioddiy kun', () => {
  it('mediana', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it('odatdagi kun — jim', () => {
    expect(
      detectAnomaly(
        series((i) => 10 + (i % 3), 11),
        'ordersCreated',
      ),
    ).toBeNull();
  });

  it('keskin kamayish — topiladi, haftaning o‘sha kuni bilan', () => {
    // O‘sha kunlar: 10, 11, 12, 10, 11, 12, 10, 11 → mediana 11.
    const r = detectAnomaly(
      series((i) => 10 + (i % 3), 2),
      'ordersCreated',
    );
    expect(r).toMatchObject({ direction: 'drop', value: 2, weeks: 8 });
  });

  it('o‘sish — buyurtma uchun yaxshi, anomaliya emas', () => {
    expect(
      detectAnomaly(
        series((i) => 10 + (i % 3), 40),
        'ordersCreated',
      ),
    ).toBeNull();
  });

  it('bekor qilish uchun aksincha — oshish yomon', () => {
    const r = detectAnomaly(
      series(() => 4, 15, 'ordersCancelled'),
      'ordersCancelled',
    );
    expect(r).toMatchObject({ direction: 'spike', z: null });
  });

  it('kichik sonlar hukm qilinmaydi', () => {
    expect(
      detectAnomaly(
        series(() => 1, 0),
        'ordersCreated',
      ),
    ).toBeNull();
  });

  it('tarix kam — hukm yo‘q', () => {
    const short = series(() => 10, 0).slice(-30);
    expect(detectAnomaly(short, 'ordersCreated')).toBeNull();
  });

  it('topilma matni hafta kunini aytadi', () => {
    const r = detectAnomaly(
      series((i) => 10 + (i % 3), 2),
      'ordersCreated',
    )!;
    const f = anomalyFinding(r, '2026-10-26');
    expect(weekdayUz('2026-10-26')).toBe('dushanba');
    expect(f.id).toBe('anomaly_ordersCreated');
    expect(f.facts[0]).toContain('dushanba');
  });
});
