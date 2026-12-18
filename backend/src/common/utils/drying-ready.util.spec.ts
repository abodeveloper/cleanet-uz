import {
  defaultDryingMinutesFor,
  DEFAULT_DRYING_MINUTES_BY_KIND,
  dryReadyAtOf,
} from './drying-ready.util';

describe('dryReadyAtOf', () => {
  const washedAt = new Date('2026-12-09T10:00:00Z');
  const hour = 3_600_000;

  it('yuvishda muzlatilgan vaqt ustun — korxona soati e’tiborga olinmaydi', () => {
    const dryReadyAt = new Date(washedAt.getTime() + 2 * hour);
    expect(dryReadyAtOf({ washedAt, dryReadyAt }, 8)).toEqual(dryReadyAt);
  });

  it('muzlatilgan vaqt yuvilgan payt bo‘lsa — quritish kutilmaydi', () => {
    expect(dryReadyAtOf({ washedAt, dryReadyAt: washedAt }, 8)).toBeNull();
  });

  it('eski yozuv — korxona soati; 0 bo‘lsa kutilmaydi', () => {
    expect(dryReadyAtOf({ washedAt, dryReadyAt: null }, 4)).toEqual(
      new Date(washedAt.getTime() + 4 * hour),
    );
    expect(dryReadyAtOf({ washedAt, dryReadyAt: null }, 0)).toBeNull();
    expect(dryReadyAtOf({ washedAt: null, dryReadyAt: null }, 4)).toBeNull();
  });
});

describe('defaultDryingMinutesFor', () => {
  it('turlar farq qiladi — gilam va matras bir xil emas', () => {
    expect(defaultDryingMinutesFor('carpet')).toBe(
      DEFAULT_DRYING_MINUTES_BY_KIND.carpet,
    );
    expect(defaultDryingMinutesFor('mattress')).toBe(
      DEFAULT_DRYING_MINUTES_BY_KIND.mattress,
    );
    expect(defaultDryingMinutesFor('carpet')).not.toBe(
      defaultDryingMinutesFor('mattress'),
    );
    expect(defaultDryingMinutesFor('quilt')).toBeGreaterThan(
      defaultDryingMinutesFor('pillow'),
    );
  });
});
