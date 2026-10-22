import { describe, expect, it } from 'vitest';
import { buildTimeline, vehiclePosition } from './vehicle-timeline';

describe('vehiclePosition', () => {
  const last = { lat: 1, lng: 2, speed: 0, course: null, ignition: null, recordedAt: '2026-10-22T08:00:00Z' };
  it('tracker jim — telefon zaxirasi, aks holda tracker nuqtasi', () => {
    expect(vehiclePosition({ last, phoneFallback: { lat: 3, lng: 4, recordedAt: '2026-10-22T09:00:00Z' } }))
      .toMatchObject({ lat: 3, viaPhone: true });
    expect(vehiclePosition({ last, phoneFallback: null })).toMatchObject({ lat: 1, viaPhone: false });
    expect(vehiclePosition({ last: null })).toBeNull();
  });
});

describe('buildTimeline', () => {
  it('safar, to‘xtash va hodisa vaqt bo‘yicha; «onlayn» qatori yo‘q', () => {
    const items = buildTimeline({
      trips: [{ from: '2026-10-22T09:00:00Z', to: '2026-10-22T09:30:00Z', distanceKm: 12, maxSpeedKmh: 60 }],
      stops: [{ from: '2026-10-22T09:30:00Z', to: '2026-10-22T10:15:00Z', minutes: 45, lat: 1, lng: 2, engineOn: false }],
      events: [
        { kind: 'powerCut', at: '2026-10-22T09:40:00Z', lat: null, lng: null, speed: null },
        { kind: 'online', at: '2026-10-22T09:50:00Z', lat: null, lng: null, speed: null },
      ],
    });
    expect(items.map((i) => i.kind)).toEqual(['trip', 'stop', 'event']);
  });
});
