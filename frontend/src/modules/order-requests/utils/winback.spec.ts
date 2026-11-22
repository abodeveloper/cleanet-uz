import { describe, expect, it } from 'vitest';
import { rhythmLabel, spanLabel } from './winback';

const t = (key: string, p?: Record<string, string | number>) =>
  `${key.split('.').pop()}:${p?.count}`;

describe('qaytarish matnlari', () => {
  it('ritm oy, hafta, kun bilan', () => {
    expect(rhythmLabel(90, t)).toBe('months:3');
    expect(rhythmLabel(35, t)).toBe('weeks:5');
    expect(rhythmLabel(10, t)).toBe('days:10');
  });
  it('kechikish nol bo‘lsa ham kamida 1 kun', () => {
    expect(spanLabel(0, t)).toBe('days:1');
    expect(spanLabel(130, t)).toBe('months:4');
  });
});
