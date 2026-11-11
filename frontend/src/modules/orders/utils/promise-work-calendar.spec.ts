import { describe, expect, it } from 'vitest';
import { countsWorkingDays, isPromiseDayOff, type PromiseRules } from './promise-preview';

const base: PromiseRules = {
  autoPromiseEnabled: true,
  standardLeadDays: 3,
  expressLeadDays: 1,
  promiseHour: 18,
};

describe('tayyor bo‘lish muddati — sex kalendari', () => {
  it('kalendar yo‘q yoki har kun ish kuni — «kun», «ish kuni» emas', () => {
    expect(countsWorkingDays(base)).toBe(false);
    expect(countsWorkingDays({ ...base, workCalendar: null })).toBe(false);
    expect(
      countsWorkingDays({ ...base, workCalendar: { workDays: [1, 2, 3, 4, 5, 6, 7], holidays: [] } }),
    ).toBe(false);
    expect(
      countsWorkingDays({ ...base, workCalendar: { workDays: [1, 2, 3, 4, 5, 6], holidays: [] } }),
    ).toBe(true);
  });

  it('qo‘lda sana dam olish / bayram kuniga tushsa — eslatma (taqiq emas)', () => {
    const rules = {
      ...base,
      workCalendar: { workDays: [1, 2, 3, 4, 5, 6], holidays: ['2026-03-21'] },
    };
    expect(isPromiseDayOff('2026-03-08T18:00', rules)).toBe(true); // yakshanba
    expect(isPromiseDayOff('2026-03-21T18:00', rules)).toBe(true); // bayram
    expect(isPromiseDayOff('2026-03-09T18:00', rules)).toBe(false);
    expect(isPromiseDayOff('2026-03-08T18:00', base)).toBe(false); // kalendar yo'q
    expect(isPromiseDayOff('', rules)).toBe(false);
  });
});
