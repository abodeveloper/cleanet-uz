import { describe, expect, it } from 'vitest';
import { groupOrderItems, showLines } from './item-groups';

const g = (measure: string, size: string | null, amount: number | null, sum: number, extra: Record<string, unknown> = {}) =>
  ({ name: 'Gilam', kind: 'carpet', measure, rate: '12 000 so‘m/m²', sum, terminal: null, unit: 'm2', amount, size, ...extra }) as never;

describe('Kabinet buyumlari — xizmat bo‘yicha guruh', () => {
  it('har xil o‘lchamli gilamlar BITTA guruhda, o‘lchamlar ro‘yxati bilan', () => {
    const [carpet] = groupOrderItems([
      g('3×4 m (12 m²)', '3×4 m', 12, 144000),
      g('3×4 m (12 m²)', '3×4 m', 12, 144000),
      g('2×3 m (6 m²)', '2×3 m', 6, 72000),
    ]);
    expect(carpet.count).toBe(3);
    expect(carpet.sum).toBe(360000);
    expect(carpet.amount).toBe(30);
    expect(carpet.lines).toEqual([
      { measure: '3×4 m (12 m²)', label: '3×4 m', count: 2, sum: 288000 },
      { measure: '2×3 m (6 m²)', label: '2×3 m', count: 1, sum: 72000 },
    ]);
    expect(showLines(carpet)).toBe(true);
  });

  it('o‘lchanmagan buyum bo‘lsa jami maydon aytilmaydi', () => {
    const [carpet] = groupOrderItems([g('3×4 m (12 m²)', '3×4 m', 12, 144000), g('o‘lcham kutilmoqda', null, null, 0)]);
    expect(carpet.amount).toBeNull();
  });

  it('donali xizmatda soni dona bo‘yicha, ro‘yxatsiz', () => {
    const [quilt] = groupOrderItems([g('2 dona', null, 2, 100000, { name: 'Ko‘rpa', unit: 'pc', rate: '50 000 so‘m/dona' })]);
    expect(quilt.count).toBe(2);
    expect(showLines(quilt)).toBe(false);
  });

  it('bitta buyumda ro‘yxat chizilmaydi', () => {
    expect(showLines(groupOrderItems([g('3×4 m (12 m²)', '3×4 m', 12, 144000)])[0])).toBe(false);
  });
});
