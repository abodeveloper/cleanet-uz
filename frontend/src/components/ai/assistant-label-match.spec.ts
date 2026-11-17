import { describe, expect, it } from 'vitest';
import { labelContainsWords } from './AssistantMessageBody';

describe('javobdagi qalin nom → menyu sahifasi', () => {
  it('butun so‘z yoki o‘zbekcha qo‘shimcha bilan — mos', () => {
    expect(labelContainsWords('kassaga topshirish', 'topshirish')).toBe(true);
    expect(labelContainsWords('ish statistikasi', 'statistika')).toBe(true);
  });
  it('so‘zning bir qismi — mos EMAS («Telefon» ≠ «Telefoniya»)', () => {
    expect(labelContainsWords('telefoniya', 'telefon')).toBe(false);
    expect(labelContainsWords('mijozlar', 'mijozla')).toBe(false);
  });
});
