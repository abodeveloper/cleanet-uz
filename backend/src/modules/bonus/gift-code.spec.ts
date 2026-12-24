import { PROMO_CODE_PATTERN } from '../promotions/dto/promotions.dto';
import { giftCodeCandidates } from './gift-code';

describe('shaxsiy promokod matni', () => {
  const first = (name: string | null, type: 'percent' | 'amount', v: number) =>
    giftCodeCandidates(name, type, v)[0];

  it('ism + chegirma; kirill va tutuq belgisi lotinga', () => {
    expect(first('Dilnoza Karimova', 'percent', 20)).toBe('DILNOZA20');
    expect(first('O‘tkir Yo‘ldoshev', 'percent', 15)).toBe('OTKIR15');
    expect(first('Шаҳзод Алиев', 'percent', 10)).toBe('SHAHZOD10');
    expect(first('Dilnoza', 'amount', 20_000)).toBe('DILNOZA20MING');
    expect(first('Dilnoza', 'amount', 15_500)).toBe('DILNOZA15500');
  });

  it('ismi yo‘q yoki juda qisqa bo‘lsa ham kod chiqadi', () => {
    expect(first(null, 'percent', 20)).toBe('SOVGA20');
    expect(first('+998 90 123', 'percent', 20)).toBe('SOVGA20');
    expect(first('Al', 'percent', 20)).toBe('SOVGA20');
  });

  it('band bo‘lsa keyingisi: son o‘zgarmaydi, hammasi yaroqli va turli', () => {
    const list = giftCodeCandidates('Dilnoza Karimova', 'percent', 20);
    expect(list.slice(0, 3)).toEqual(['DILNOZA20', 'DILNOZAK20', 'DILNOZAA20']);
    expect(new Set(list).size).toBe(list.length);
    expect(list.length).toBeGreaterThan(700);
    expect(
      list.every((c) => PROMO_CODE_PATTERN.test(c) && c.endsWith('20')),
    ).toBe(true);
  });
});
