import { describe, expect, it } from 'vitest';
import { daysPast } from './days-past';

describe('muddat necha kun oldin edi', () => {
  // Toshkentda 27-dekabr, 00:30.
  const now = Date.parse('2026-12-26T19:30:00Z');
  it('kun chegarasi Toshkent bo‘yicha, soatga qaramaydi', () => {
    expect(daysPast('2026-12-26T18:59:00Z', now)).toBe(1); // 26-dekabr 23:59
    expect(daysPast('2026-12-26T19:01:00Z', now)).toBe(0); // 27-dekabr 00:01
    expect(daysPast('2026-12-17T10:00:00Z', now)).toBe(10);
    expect(daysPast('2026-12-30T10:00:00Z', now)).toBe(0);
  });
});
