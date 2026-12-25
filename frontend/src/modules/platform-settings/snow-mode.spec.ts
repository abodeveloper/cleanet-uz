import { describe, expect, it } from 'vitest';
import { parseMonthDay, toMonthDay } from './snow-mode';

describe('bayram qori sanasi', () => {
  it('oy almashganda yo‘q kun tanlanib qolmaydi', () => {
    expect(parseMonthDay('12-31')).toEqual({ month: 12, day: 31 });
    expect(toMonthDay(11, 31)).toBe('11-30');
    expect(toMonthDay(2, 31)).toBe('02-29');
    expect(toMonthDay(1, 5)).toBe('01-05');
  });
});
