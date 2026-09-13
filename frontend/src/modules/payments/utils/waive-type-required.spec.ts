import { describe, expect, it } from 'vitest';
import { orderWaiveNeedsManualType } from './waive-type-required';

describe('orderWaiveNeedsManualType', () => {
  it('limit ichida — tur so‘ralmaydi (tizim threshold qo‘yadi)', () => {
    expect(orderWaiveNeedsManualType(1837.5, 5000)).toBe(false);
    expect(orderWaiveNeedsManualType(5000, 5000)).toBe(false);
    expect(orderWaiveNeedsManualType(0, 5000)).toBe(false);
  });

  it('limitdan ortiq — tur majburiy', () => {
    expect(orderWaiveNeedsManualType(5000.02, 5000)).toBe(true);
    expect(orderWaiveNeedsManualType(10000, 5000)).toBe(true);
  });
});
