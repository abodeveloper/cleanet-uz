import { fromTiyin, roundMoney, sumMoney, toTiyin } from './money.util';

describe('money.util', () => {
  describe('roundMoney', () => {
    it('tiyinga yaxlitlaydi (yarmi yuqoriga)', () => {
      expect(roundMoney(1234.5678)).toBe(1234.57);
      expect(roundMoney(1234.564)).toBe(1234.56);
      expect(roundMoney(0.005)).toBe(0.01);
    });

    it('suzuvchi nuqta artefaktlarini tozalaydi', () => {
      // 0.1 + 0.2 = 0.30000000000000004
      expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    });

    it('cheksiz/NaN uchun 0', () => {
      expect(roundMoney(NaN)).toBe(0);
      expect(roundMoney(Infinity)).toBe(0);
    });
  });

  describe('toTiyin / fromTiyin', () => {
    it('so\'m ↔ tiyin', () => {
      expect(toTiyin(12.34)).toBe(1234);
      expect(fromTiyin(1234)).toBe(12.34);
    });
  });

  describe('sumMoney', () => {
    it('yig\'indi drift bermaydi', () => {
      const vals = Array(10000).fill(0.1);
      // Oddiy reduce: 999.9999999999xxx; sumMoney aniq 1000.
      expect(sumMoney(vals)).toBe(1000);
    });

    it('sumMoney = Σ round(xᵢ), va round(Σ) dan farq qilishi mumkin', () => {
      // Har biri tiyindan kichik fraksiya bilan (masalan earned*share)
      const earned = [333.333, 333.333, 333.334];
      const sumOfRounded = earned
        .map((x) => roundMoney(x))
        .reduce((s, x) => s + x, 0);

      // sumMoney = qatorlarni tiyinga yaxlitlab yig'adi = Σ round(xᵢ)
      expect(sumMoney(earned)).toBeCloseTo(sumOfRounded, 2);
      expect(sumMoney(earned)).toBe(999.99);

      // round(Σ) esa 1000 — ya'ni 1 tiyinga farq. Payroll jami "qatorlar
      // yig'indisi" (sumMoney) bo'lgani uchun SALARY chiqimi = Σ qatorlar.
      expect(roundMoney(333.333 + 333.333 + 333.334)).toBe(1000);
    });
  });
});
