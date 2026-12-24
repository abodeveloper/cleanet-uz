import { describe, expect, it } from 'vitest';
import { articleSamples, unusedSamples } from './samples';

describe('maqola namunalari', () => {
  it.each(['uz-latn', 'ru'])('%s — forma chegaralariga sig‘adi va va’da bermaydi', (l) => {
    for (const s of articleSamples(l)) {
      expect(s.title.length).toBeLessThanOrEqual(120);
      expect(s.summary.length).toBeLessThanOrEqual(300);
      expect(s.sections.length).toBeGreaterThanOrEqual(3);
      const text = JSON.stringify(s);
      expect(text).not.toMatch(/so‘m|сум|kafolat|гаранти|chegirma|скидк|xlor|хлор|oqartirgich|отбелив/i);
    }
  });
  it('ikkala tilda bir xil to‘plam', () => {
    const shape = (l: string) => articleSamples(l).map((s) => [s.key, s.kind, s.sections.length]);
    expect(shape('ru')).toEqual(shape('uz-latn'));
  });
  it('olingan namuna qayta taklif qilinmaydi', () => {
    const [first, ...rest] = articleSamples('uz-latn');
    expect(unusedSamples('uz-latn', [` ${first.title} `])).toEqual(rest);
  });
});
