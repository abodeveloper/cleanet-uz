import { describe, expect, it } from 'vitest';
import { groupOrderItems, showLines } from './item-groups';

const R12 = '12 000 so‘m/m²';
const R15 = '15 000 so‘m/m²';
const g = (measure: string, size: string | null, amount: number | null, sum: number, extra: Record<string, unknown> = {}) =>
  ({ name: 'Gilam', kind: 'carpet', measure, rate: R12, sum, terminal: null, unit: 'm2', amount, size, ...extra }) as never;

describe('Kabinet buyumlari — buyum bo‘yicha guruh', () => {
  it('bir xil ikki gilam — ro‘yxatsiz, hisob sarlavha ostida', () => {
    const [carpet] = groupOrderItems([g('3×4 m (12 m²)', '3×4 m', 12, 144000), g('3×4 m (12 m²)', '3×4 m', 12, 144000)]);
    expect(carpet.count).toBe(2);
    expect(showLines(carpet)).toBe(false);
  });

  it('har xil o‘lcham — bitta guruh, o‘lchamlar ro‘yxati, umumiy narx sarlavhada', () => {
    const [carpet] = groupOrderItems([
      g('3×4 m (12 m²)', '3×4 m', 12, 144000),
      g('3×4 m (12 m²)', '3×4 m', 12, 144000),
      g('2×3 m (6 m²)', '2×3 m', 6, 72000),
    ]);
    expect(carpet.sum).toBe(360000);
    expect(carpet.amount).toBe(30);
    expect(carpet.sharedRate).toBe(R12);
    expect(carpet.lines.map((l) => [l.label, l.count, l.sum])).toEqual([
      ['3×4 m', 2, 288000],
      ['2×3 m', 1, 72000],
    ]);
    expect(showLines(carpet)).toBe(true);
  });

  it('har xil NARX — baribir bitta «Gilam», narx har qatorda', () => {
    const groups = groupOrderItems([g('3×4 m (12 m²)', '3×4 m', 12, 144000), g('3×4 m (12 m²)', '3×4 m', 12, 180000, { rate: R15 })]);
    expect(groups).toHaveLength(1);
    expect(groups[0].sharedRate).toBeNull();
    expect(groups[0].lines.map((l) => l.rate)).toEqual([R12, R15]);
    expect(showLines(groups[0])).toBe(true);
  });

  it('o‘lchanmagan buyum bo‘lsa jami maydon aytilmaydi', () => {
    const [carpet] = groupOrderItems([g('3×4 m (12 m²)', '3×4 m', 12, 144000), g('o‘lcham kutilmoqda', null, null, 0)]);
    expect(carpet.amount).toBeNull();
  });

  it('donali xizmatda soni dona bo‘yicha', () => {
    const [quilt] = groupOrderItems([g('2 dona', null, 2, 100000, { name: 'Ko‘rpa', unit: 'pc', rate: '50 000 so‘m/dona' })]);
    expect(quilt.count).toBe(2);
    expect(showLines(quilt)).toBe(false);
  });
});
