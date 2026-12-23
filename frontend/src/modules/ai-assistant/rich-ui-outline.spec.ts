import { describe, expect, it } from 'vitest';
import { richUiOutline } from './rich-ui-outline';

describe('kutish shakli blok tarkibidan', () => {
  const FULL = `root = Stack([e1, e2, e3])
e1 = OverviewCardBlock([OverviewCardItem("a"), OverviewCardItem("b"), OverviewCardItem("c")])
e2 = Card([CardHeader("Kunlik"), BarChart(["1", "2"], [Series("Tushum", [3, 4])])])
e3 = Card([Table([Col("Mijoz", ["Sardor [VIP]", "Nodira", "Jasur"]), Col("Qarz", [1, 2, 3])])])`;

  it('qismlar tartibi va soni', () => {
    expect(richUiOutline(FULL)).toEqual([
      { kind: 'cards', count: 3 },
      { kind: 'chart' },
      { kind: 'table', rows: 3 },
    ]);
  });

  it('yarim yozilgan blokda yiqilmaydi, faqat o‘sadi', () => {
    let last = 0;
    for (let n = 0; n <= FULL.length; n += 1) {
      const parts = richUiOutline(FULL.slice(0, n));
      expect(parts.length).toBeGreaterThanOrEqual(last);
      last = parts.length;
    }
  });

  it('noma’lum blok — bo‘sh ro‘yxat', () => {
    expect(richUiOutline('root = Stack([')).toEqual([]);
  });
});
