import { describe, expect, it } from 'vitest';
import { formatMonthYear } from './format-date';

describe('formatMonthYear — oy sarlavhasi', () => {
  it('ruschada bosh kelishik: «Декабрь», «Декабря» emas', () => {
    expect(formatMonthYear(2026, 11, 'ru')).toBe('Декабрь 2026');
    expect(formatMonthYear(2027, 4, 'ru')).toBe('Май 2027');
  });

  it('qolgan tillarda lug‘atdagi oy, bosh harf bilan', () => {
    expect(formatMonthYear(2026, 11, 'uz-Latn')).toBe('Dekabr 2026');
    expect(formatMonthYear(2026, 11, 'en')).toBe('December 2026');
  });
});
