import { describe, expect, it } from 'vitest';
import { addDaysYmd, monthCells, nextRange, shiftMonth } from './calendar-grid';

describe('calendar-grid', () => {
  it('oy dushanbadan boshlanadi va to‘liq chiqadi', () => {
    // 2026-12-01 — seshanba.
    const cells = monthCells({ year: 2026, month: 11 });
    expect(cells.slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(cells.at(-1)).toBe('2026-12-31');
    expect(monthCells({ year: 2028, month: 1 }).at(-1)).toBe('2028-02-29');
  });

  it('yil chegarasidan o‘tadi', () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('oraliq: boshlanish → tugash → yangisi; teskari bosish ham to‘g‘ri', () => {
    const first = nextRange({ from: '', to: '' }, '2026-12-18');
    expect(first).toEqual({ from: '2026-12-18', to: '' });
    expect(nextRange(first, '2026-12-15')).toEqual({ from: '2026-12-15', to: '2026-12-18' });
    expect(nextRange(first, '2026-12-18')).toEqual({ from: '2026-12-18', to: '2026-12-18' });
    expect(nextRange({ from: '2026-12-15', to: '2026-12-18' }, '2026-12-20')).toEqual({
      from: '2026-12-20',
      to: '',
    });
  });
});
