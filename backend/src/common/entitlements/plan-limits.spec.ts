import { inheritLimit } from './plan-features';

describe('inheritLimit — korxona → tarif → platforma', () => {
  it('korxonaga alohida qiymat tarifdan ustun', () => {
    expect(inheritLimit(10, 50)).toEqual({ value: 10, source: 'company' });
  });

  it('alohida 0 — cheklanmagan, tarifga o‘tmaydi', () => {
    expect(inheritLimit(0, 50)).toEqual({ value: 0, source: 'company' });
  });

  it('alohida bo‘sh — tarif qiymati', () => {
    expect(inheritLimit(null, 50)).toEqual({ value: 50, source: 'plan' });
    expect(inheritLimit(undefined, 0)).toEqual({ value: 0, source: 'plan' });
  });

  it('ikkalasi bo‘sh — platformaniki (chaqiruvchi qo‘yadi)', () => {
    expect(inheritLimit(null, null)).toEqual({
      value: null,
      source: 'platform',
    });
  });

  it('manfiy yoki yaroqsiz qiymat ishonchsiz: 0 ga tushadi yoki o‘tkaziladi', () => {
    expect(inheritLimit(-5, 50)).toEqual({ value: 0, source: 'company' });
    expect(inheritLimit(Number.NaN, 50)).toEqual({ value: 50, source: 'plan' });
  });
});
