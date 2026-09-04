import { describe, expect, it } from 'vitest';
import { suggestThresholdWaive } from './suggest-threshold-waive';

describe('suggestThresholdWaive', () => {
  const limit = 5000;

  it('31 280 → 1 280', () => {
    expect(suggestThresholdWaive(31_280, limit)).toBe(1280);
  });

  it('123 000 → 3 000', () => {
    expect(suggestThresholdWaive(123_000, limit)).toBe(3000);
  });

  it('45 280 → 280 (10 000 dan ortiq qism limitdan katta)', () => {
    expect(suggestThresholdWaive(45_280, limit)).toBe(280);
  });

  it('limit ichidagi qoldiq — tugma kerak emas', () => {
    expect(suggestThresholdWaive(4800, limit)).toBe(0);
  });

  it('yumaloq summa — mayda qism yo‘q', () => {
    expect(suggestThresholdWaive(30_000, limit)).toBe(0);
  });

  it('10 500 → 500', () => {
    expect(suggestThresholdWaive(10_500, limit)).toBe(500);
  });
});
