import { describe, expect, it } from 'vitest';
import { driverMapState, minutesSince, sortDriversForMap } from './driver-freshness';

const NOW = Date.parse('2026-10-21T10:00:00Z');
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const point = (min: number) => ({ lat: 41.3, lng: 69.2, accuracy: 10, speed: null, recordedAt: ago(min) });

describe('driverMapState', () => {
  it('yo‘lda emas — idle (joyi bo‘lsa ham)', () => {
    expect(driverMapState({ onRoad: false, last: point(1) }, NOW)).toBe('idle');
  });
  it('yo‘lda, nuqta yangi — live', () => {
    expect(driverMapState({ onRoad: true, last: point(2) }, NOW)).toBe('live');
  });
  it('yo‘lda, nuqta eski — stale', () => {
    expect(driverMapState({ onRoad: true, last: point(10) }, NOW)).toBe('stale');
  });
  it('yo‘lda, bugun nuqta yo‘q — noSignal', () => {
    expect(driverMapState({ onRoad: true, last: null }, NOW)).toBe('noSignal');
  });
});

describe('ro‘yxat tartibi va vaqt', () => {
  it('e‘tibor talab qiladigani tepada', () => {
    const list = sortDriversForMap(
      [
        { fullName: 'A', onRoad: false, last: null },
        { fullName: 'B', onRoad: true, last: point(1) },
        { fullName: 'C', onRoad: true, last: null },
        { fullName: 'D', onRoad: true, last: point(20) },
      ],
      NOW,
    );
    expect(list.map((d) => d.fullName)).toEqual(['C', 'D', 'B', 'A']);
  });
  it('daqiqalar', () => {
    expect(minutesSince(ago(7.5), NOW)).toBe(7);
  });
});
