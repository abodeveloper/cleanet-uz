import { describe, expect, it } from 'vitest';
import { operatorsVerdict, speedVerdict } from './lead-verdicts';

const speed = (fast: [number, number], slow: [number, number]) =>
  speedVerdict([
    { bucket: 'fast', total: fast[0], converted: fast[1] },
    { bucket: 'mid', total: 50, converted: 20 },
    { bucket: 'slow', total: slow[0], converted: slow[1] },
  ]);
const op = (name: string, contacted: number, converted: number) => ({ name, contacted, converted });

describe('«Natijalar» hukmlari', () => {
  it('javob tezligi: 40% va 39% — ta’sir yo‘q, katta farq — foizlari bilan', () => {
    expect(speed([10, 4], [100, 39])).toEqual({ type: 'none' });
    expect(speed([20, 12], [20, 6])).toEqual({ type: 'faster', fast: 60, slow: 30 });
    expect(speed([20, 4], [20, 12])).toEqual({ type: 'none' });
  });

  it('javob tezligi: namuna kichik bo‘lsa hukm yo‘q', () => {
    expect(speed([4, 4], [100, 10])).toEqual({ type: 'little' });
    expect(speedVerdict([])).toEqual({ type: 'little' });
  });

  it('operatorlar: kichik farqda «eng yaxshi» aytilmaydi', () => {
    expect(operatorsVerdict([op('Jasur', 40, 16), op('Dilnoza', 19, 7)])).toEqual({ type: 'similar' });
    expect(operatorsVerdict([op('Jasur', 40, 8), op('Dilnoza', 20, 10)])).toMatchObject({
      type: 'best',
      operator: { name: 'Dilnoza' },
      rate: 50,
    });
  });

  it('operatorlar: yolg‘iz yoki kam gaplashgan odam solishtirilmaydi', () => {
    expect(operatorsVerdict([op('Jasur', 40, 8)])).toBeNull();
    expect(operatorsVerdict([op('Jasur', 40, 8), op('Yangi', 3, 3)])).toBeNull();
  });
});
