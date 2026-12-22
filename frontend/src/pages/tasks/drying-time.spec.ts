import { describe, expect, it } from 'vitest';
import { dryingTimeKey, dryingTimeOptions } from './drying-state';

describe('buyumning qurish vaqti', () => {
  it('odatdagi vaqt tayyor vaqtlar ichida o‘z o‘rnida turadi', () => {
    expect(dryingTimeOptions(180)).toEqual([60, 120, 180, 240, 360]);
    expect(dryingTimeOptions(150)).toEqual([60, 120, 150, 180, 240, 360]);
    expect(dryingTimeOptions(null)).toEqual([60, 120, 180, 240, 360]);
  });

  it('boshqa vaqt qo‘yilgan bo‘lsa «odatda» deyilmaydi', () => {
    expect(dryingTimeKey(180, 180)).toBe('usual');
    expect(dryingTimeKey(240, 180)).toBe('set');
    expect(dryingTimeKey(240, null)).toBe('set');
    expect(dryingTimeKey(240, undefined)).toBe('usual');
  });
});
