import {
  assertCalendarDay,
  assertDayStarted,
  assertMoneyNotInFuture,
} from './money-date.util';

describe('pul sanasi', () => {
  const now = new Date('2026-12-23T19:30:00Z'); // Toshkentda 24-dekabr 00:30

  it('kelajak rad etiladi, telefon soatining ozgina farqi — yo‘q', () => {
    expect(() =>
      assertMoneyNotInFuture(new Date('2026-12-24T05:00:00Z'), now),
    ).toThrow(/Kelajakdagi sana/);
    expect(() =>
      assertMoneyNotInFuture(new Date('2026-12-23T19:35:00Z'), now),
    ).not.toThrow();
    expect(() => assertMoneyNotInFuture(new Date('xato'), now)).toThrow(
      /noto‘g‘ri/,
    );
  });

  it('kun Toshkent taqvimi bilan', () => {
    expect(() => assertDayStarted('2026-12-24', now)).not.toThrow();
    expect(() => assertDayStarted('2026-12-25', now)).toThrow(/hali kelmagan/);
  });

  it('taqvimda yo‘q kun', () => {
    for (const day of ['2026-13-45', '2026-02-30'])
      expect(() => assertCalendarDay(day)).toThrow(/sana yo‘q/);
    expect(() => assertCalendarDay('2028-02-29')).not.toThrow();
  });
});
