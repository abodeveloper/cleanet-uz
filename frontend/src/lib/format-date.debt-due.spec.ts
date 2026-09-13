import { describe, expect, it } from 'vitest';
import {
  fromDateLocalValue,
  toDateLocalValue,
} from './format-date';

describe('qarz muddati — kun (soatsiz)', () => {
  it('toDateLocalValue faqat sanani qaytaradi', () => {
    // 2026-09-17 01:13 Toshkent = 2026-09-16 20:13 UTC
    expect(toDateLocalValue('2026-09-16T20:13:00.000Z')).toBe('2026-09-17');
  });

  it('fromDateLocalValue kun oxiriga (Toshkent 23:59:59) yozadi', () => {
    const iso = fromDateLocalValue('2026-09-17');
    expect(iso).toBeTruthy();
    // 23:59:59 +05 = 18:59:59 UTC
    expect(iso).toBe('2026-09-17T18:59:59.000Z');
  });

  it('eski datetime-local qiymatidan ham faqat sanani oladi', () => {
    expect(fromDateLocalValue('2026-09-17T01:13')).toBe(
      '2026-09-17T18:59:59.000Z',
    );
  });
});
