import { describe, expect, it } from 'vitest';
import type { PromiseRules } from './promise-preview';
import { nextReadyDays } from './next-ready-days';

const rules = (workDays: number[], holidays: string[] = []) =>
  ({ workCalendar: { workDays, holidays } }) as unknown as PromiseRules;

describe('nextReadyDays', () => {
  it('ertadan boshlab uch kun', () => {
    expect(nextReadyDays('2026-12-30')).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });
  it('dam olish kuni va bayram taklif qilinmaydi', () => {
    // 2026-12-30 — chorshanba; yakshanba dam olish.
    expect(nextReadyDays('2026-12-30', rules([1, 2, 3, 4, 5, 6], ['2027-01-01']))).toEqual([
      '2026-12-31',
      '2027-01-02',
      '2027-01-04',
    ]);
  });
  it('ish kuni yo‘q sozlamada osilib qolmaydi', () => {
    expect(nextReadyDays('2026-12-30', rules([]))).toEqual([]);
  });
});
