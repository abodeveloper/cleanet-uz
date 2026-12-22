import { describe, expect, it } from 'vitest';
import { hidePartialMarkup, hidePartialTable, keepNumbersTogether } from './answer-format';

const N = ' ';

describe('AI javobi matni', () => {
  it('raqam guruhlari va birlik bo‘linmaydi', () => {
    expect(keepNumbersTogether('qoldiq 480 000 so‘m')).toBe(`qoldiq 480${N}000${N}so‘m`);
    expect(keepNumbersTogether('1 860 000 so‘m, 42 ta')).toBe(`1${N}860${N}000${N}so‘m, 42${N}ta`);
    expect(keepNumbersTogether('12 %')).toBe(`12${N}%`);
    // oddiy so'z bilan qo'shilmaydi
    expect(keepNumbersTogether('3 tasi kechikkan')).toBe('3 tasi kechikkan');
    expect(keepNumbersTogether('#2 buyurtma')).toBe('#2 buyurtma');
  });

  it('oqimda chala jadval ko‘rinmaydi', () => {
    expect(hidePartialTable('Natija:\n| Xizmat | Buyum |')).toBe('Natija:');
    expect(hidePartialTable('Natija:\n| A | B |\n|---|---|\n| x | 1 |\n| y')).toBe(
      'Natija:\n| A | B |\n|---|---|\n| x | 1 |',
    );
    const full = 'Natija:\n| A | B |\n|---|---|\n| x | 1 |';
    expect(hidePartialTable(full)).toBe(full);
    expect(hidePartialTable('Oddiy matn')).toBe('Oddiy matn');
  });
});

describe('yozib bo‘linmagan belgi', () => {
  it('yolg‘iz ro‘yxat, sarlavha belgisi va yarim havola yashiriladi', () => {
    expect(hidePartialMarkup('Sabab:\n-')).toBe('Sabab:\n');
    expect(hidePartialMarkup('Sabab:\n- bir\n2.')).toBe('Sabab:\n- bir\n');
    expect(hidePartialMarkup('Bor.\n##')).toBe('Bor.\n');
    expect(hidePartialMarkup('Oching: [Moliya](/rep')).toBe('Oching: Moliya');
  });

  it('tugagan matnga tegilmaydi', () => {
    for (const t of ['Sabab:\n- bir', 'Jami 12.', 'Narx [taxminan] 5', '[Moliya](/reports)']) {
      expect(hidePartialMarkup(t)).toBe(t);
    }
  });
});
