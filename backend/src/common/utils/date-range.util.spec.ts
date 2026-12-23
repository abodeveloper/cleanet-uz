import { previousDateRange } from './date-range.util';

describe('previousDateRange', () => {
  const week = {
    from: new Date('2026-12-21T00:00:00+05:00'),
    to: new Date('2026-12-27T23:59:59.999+05:00'),
  };

  it('tugagan davr — oldingi to‘liq davr bilan', () => {
    const prev = previousDateRange(week, new Date('2026-12-28T09:00:00+05:00'));
    expect(prev.from).toEqual(new Date('2026-12-14T00:00:00+05:00'));
    expect(prev.to).toEqual(new Date('2026-12-20T23:59:59.999+05:00'));
  });

  it('ketayotgan davr — oldingi davrning shu paytgacha bo‘lgan qismi bilan', () => {
    const prev = previousDateRange(week, new Date('2026-12-23T09:00:00+05:00'));
    expect(prev.from).toEqual(new Date('2026-12-14T00:00:00+05:00'));
    expect(prev.to).toEqual(new Date('2026-12-16T09:00:00+05:00'));
  });

  it('hali boshlanmagan davr — oldingi to‘liq davr', () => {
    const prev = previousDateRange(week, new Date('2026-12-20T09:00:00+05:00'));
    expect(prev.to).toEqual(new Date('2026-12-20T23:59:59.999+05:00'));
  });
});
