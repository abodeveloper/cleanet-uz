import { describe, expect, it } from 'vitest';
import { buildTimeline, collapseTimeline, vehiclePosition, dayWorkSpan } from './vehicle-timeline';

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

describe('collapseTimeline', () => {
  const trip = (i: number) => ({ kind: 'trip' as const, at: `2026-10-22T0${i}:00:00Z`, to: `2026-10-22T0${i}:30:00Z`, distanceKm: 1, maxSpeedKmh: 40 });
  it('yig‘ilganda ham dvigatel yoniq to‘xtash va dvigatel buyrug‘i yashirilmaydi', () => {
    const items = [
      ...[0, 1, 2, 3, 4, 5].map(trip),
      { kind: 'stop' as const, at: '2026-10-22T07:00:00Z', to: '2026-10-22T07:30:00Z', minutes: 30, engineOn: true, lat: 0, lng: 0 },
      { kind: 'stop' as const, at: '2026-10-22T08:00:00Z', to: '2026-10-22T08:30:00Z', minutes: 30, engineOn: false, lat: 0, lng: 0 },
    ];
    const shown = collapseTimeline(items, false);
    expect(shown).toHaveLength(6);
    expect(shown.at(-1)).toMatchObject({ kind: 'stop', engineOn: true });
    expect(collapseTimeline(items, true)).toHaveLength(8);
  });
});

describe('dayWorkSpan', () => {
  it('birinchi safar boshidan oxirgi safar oxirigacha; safarsiz kun — null', () => {
    const trip = (from: string, to: string) => ({ from, to, distanceKm: 1, maxSpeedKmh: 40 });
    expect(
      dayWorkSpan({ trips: [trip('2026-10-25T03:05:00Z', '2026-10-25T04:00:00Z'), trip('2026-10-25T12:00:00Z', '2026-10-25T13:40:00Z')] }),
    ).toEqual({ from: '2026-10-25T03:05:00Z', to: '2026-10-25T13:40:00Z' });
    expect(dayWorkSpan({ trips: [] })).toBeNull();
    expect(dayWorkSpan(undefined)).toBeNull();
  });
});
