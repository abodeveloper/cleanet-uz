import { describe, expect, it } from 'vitest';
import { formatMoney, formatNumber, toNumberValue } from './number-format';

describe('toNumberValue / formatMoney — manfiy summa', () => {
  it('satrdagi minusni saqlaydi', () => {
    expect(toNumberValue('-15000')).toBe(-15000);
    expect(toNumberValue('-15000.00')).toBe(-15000);
    expect(toNumberValue('\u221215000')).toBe(-15000);
  });

  it('formatMoney jarimani minus bilan ko‘rsatadi', () => {
    const s = formatMoney('-15000.00');
    expect(s).toContain('−');
    expect(s).toMatch(/15[\u00A0 ]000/);
  });

  it('formatNumber ham minusni ko‘rsatadi', () => {
    expect(formatNumber('-343800')).toMatch(/^−/);
  });

  it('musbat o‘zgarmaydi', () => {
    expect(toNumberValue('15000')).toBe(15000);
    expect(formatMoney('15000')).not.toContain('−');
  });
});
