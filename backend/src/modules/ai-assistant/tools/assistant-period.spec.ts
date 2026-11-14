import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import {
  businessDateOf,
  resolveToolRange,
  sanitizeCustomRange,
} from './assistant-period';

// 2026-11-14 15:00 Toshkent (10:00 UTC).
const NOW = new Date('2026-11-14T10:00:00Z');

describe('tool davri', () => {
  it('UTC lahza Toshkent kuniga o‘tadi (yarim tundan keyin — ertangi kun)', () => {
    expect(businessDateOf(new Date('2026-11-14T20:30:00Z'))).toBe('2026-11-15');
  });

  it('tayyor davr yorlig‘ida aniq sanalar turadi', () => {
    const r = resolveToolRange(
      { period: DateRangePeriod.LAST30 },
      DateRangePeriod.TODAY,
      NOW,
    );
    expect(r.query).toEqual({ period: DateRangePeriod.LAST30 });
    expect(r.label).toBe('oxirgi 30 kun (2026-10-16 — 2026-11-14)');
  });

  it('davr berilmasa — tool odatiysi', () => {
    const r = resolveToolRange(undefined, DateRangePeriod.TODAY, NOW);
    expect(r.label).toBe('bugun (2026-11-14)');
  });

  it('ixtiyoriy oraliq davrdan ustun', () => {
    const r = resolveToolRange(
      {
        period: DateRangePeriod.LAST7,
        dateFrom: '2026-09-01',
        dateTo: '2026-09-30',
      },
      DateRangePeriod.LAST30,
      NOW,
    );
    expect(r.query).toEqual({
      period: DateRangePeriod.CUSTOM,
      dateFrom: '2026-09-01',
      dateTo: '2026-09-30',
    });
    expect(r.label).toBe('2026-09-01 — 2026-09-30');
  });

  it('oxiri berilmasa — bugungacha; kelajak bugun bilan kesiladi', () => {
    expect(sanitizeCustomRange('2026-11-01', undefined, NOW)).toEqual({
      dateFrom: '2026-11-01',
      dateTo: '2026-11-14',
    });
    expect(sanitizeCustomRange('2026-11-01', '2026-12-31', NOW)?.dateTo).toBe(
      '2026-11-14',
    );
  });

  it('yaroqsiz oraliq rad etiladi va odatiy davrga qaytiladi', () => {
    expect(sanitizeCustomRange('2026-02-31', '2026-03-05', NOW)).toBeNull();
    expect(sanitizeCustomRange('2026-11-10', '2026-11-01', NOW)).toBeNull();
    expect(sanitizeCustomRange('kecha', undefined, NOW)).toBeNull();
    expect(sanitizeCustomRange('2026-12-01', undefined, NOW)).toBeNull();
    expect(sanitizeCustomRange('2024-01-01', '2026-11-14', NOW)).toBeNull();
    const r = resolveToolRange(
      { dateFrom: 'yomon' },
      DateRangePeriod.LAST7,
      NOW,
    );
    expect(r.query).toEqual({ period: DateRangePeriod.LAST7 });
  });

  it('modeldan «custom» davri sanasiz kelsa — odatiysi', () => {
    const r = resolveToolRange(
      { period: DateRangePeriod.CUSTOM },
      DateRangePeriod.LAST7,
      NOW,
    );
    expect(r.query).toEqual({ period: DateRangePeriod.LAST7 });
  });
});
