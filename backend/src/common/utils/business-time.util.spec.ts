import { qualityCallTime } from './business-time.util';

describe('qualityCallTime — yetkazilgandan N soat keyin, ish vaqtida', () => {
  // Toshkent = UTC+5
  const at = (iso: string) => new Date(iso);
  it('kunduzi yetkazilsa — ertasi kuni ertalab (18 soat, 10:00 dan oldin → 10:00)', () => {
    expect(qualityCallTime(at('2026-11-20T10:00:00Z'), 18, 10).toISOString()).toBe(
      '2026-11-21T05:00:00.000Z',
    );
  });
  it('ish vaqtiga tushsa — o`sha payt', () => {
    expect(qualityCallTime(at('2026-11-20T15:00:00Z'), 18, 10).toISOString()).toBe(
      '2026-11-21T09:00:00.000Z',
    );
  });
  it('kechqurun tushsa — ertasi kuni ertalab', () => {
    expect(qualityCallTime(at('2026-11-20T10:00:00Z'), 6, 10).toISOString()).toBe(
      '2026-11-21T05:00:00.000Z',
    );
  });
});
