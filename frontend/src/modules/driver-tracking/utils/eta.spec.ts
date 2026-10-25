import { describe, expect, it } from 'vitest';
import { etaText } from './eta';

const t = (key: string, p?: Record<string, string | number>) =>
  `${key}|${Object.entries(p ?? {}).map(([k, v]) => `${k}=${v}`).join(',')}`;

describe('etaText', () => {
  it('yo‘l bo‘ylab — oddiy, xizmat yo‘q — «≈» kaliti', () => {
    expect(etaText(t, { km: 3.9, minutes: 7, approx: false })).toMatch(/^driverTracking\.eta\|km=3,9/);
    expect(etaText(t, { km: 4.5, minutes: 9, approx: true })).toMatch(/^driverTracking\.etaApprox\|/);
  });
});
