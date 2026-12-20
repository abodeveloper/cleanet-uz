import { describe, expect, it } from 'vitest';
import { completeTime, isFullTime, typeTime } from './time-input';

const type = (keys: string) => [...keys].reduce((text, key) => typeTime(text + key, text), '');

describe('qo‘lda yoziladigan vaqt', () => {
  it('raqamlar «HH:mm» ga aylanadi', () => {
    expect(type('0847')).toBe('08:47');
    expect(type('847')).toBe('08:47');
    expect(type('2359')).toBe('23:59');
    expect(type('1:30')).toBe('01:30');
  });

  it('mavjud bo‘lmagan vaqt yozilmaydi', () => {
    expect(type('25')).toBe('2');
    expect(type('0870')).toBe('08:07');
    expect(isFullTime('24:00')).toBe(false);
  });

  it('o‘chirish to‘xtab qolmaydi', () => {
    expect(typeTime('08:4', '08:47')).toBe('08:4');
    expect(typeTime('08:', '08:4')).toBe('08');
    expect(typeTime('0', '08')).toBe('0');
    expect(typeTime('', '0')).toBe('');
  });

  it('chala vaqt chiqishda to‘ldiriladi', () => {
    expect(completeTime('09')).toBe('09:00');
    expect(completeTime('1')).toBe('01:00');
    expect(completeTime('13:3')).toBe('13:30');
    expect(completeTime('')).toBe('');
  });
});
