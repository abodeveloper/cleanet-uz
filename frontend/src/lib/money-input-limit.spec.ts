import { describe, expect, it } from 'vitest';
import { limitMoneyInput } from './number-format';

/**
 * Pul maydoni bazaga sig'maydigan sonni QABUL QILMAYDI — xato saqlashda
 * emas, yozayotganda ko'rinadi (ilgari «numeric field overflow» chiqardi).
 */
describe('limitMoneyInput', () => {
  it('butun qism 10 xonadan oshmaydi', () => {
    expect(limitMoneyInput('12123123123456')).toBe('1212312312');
    expect(limitMoneyInput('9999999999')).toBe('9999999999');
  });

  it('kasr qismi saqlanadi', () => {
    expect(limitMoneyInput('12123123123.50')).toBe('1212312312.50');
    expect(limitMoneyInput('150000.5')).toBe('150000.5');
  });
});
