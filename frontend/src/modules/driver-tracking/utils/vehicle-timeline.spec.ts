import { describe, expect, it } from 'vitest';
import { buildTimeline, collapseTimeline, hiddenNotableCount, overspeedText, vehiclePosition, dayWorkSpan } from './vehicle-timeline';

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
  it('safar, to‘xtash va hodisa — eng yangisi birinchi; «onlayn» qatori yo‘q', () => {
    const items = buildTimeline({
      trips: [{ from: '2026-10-22T09:00:00Z', to: '2026-10-22T09:30:00Z', distanceKm: 12, maxSpeedKmh: 60 }],
      stops: [{ from: '2026-10-22T09:30:00Z', to: '2026-10-22T10:15:00Z', minutes: 45, lat: 1, lng: 2, engineOn: false }],
      events: [
        { kind: 'powerCut', at: '2026-10-22T09:40:00Z', lat: null, lng: null, speed: null },
        { kind: 'online', at: '2026-10-22T09:50:00Z', lat: null, lng: null, speed: null },
      ],
    });
    expect(items.map((i) => i.kind)).toEqual(['event', 'stop', 'trip']);
  });
});

describe('collapseTimeline', () => {
  const trip = (i: number) => ({ kind: 'trip' as const, at: `2026-10-22T0${i}:00:00Z`, to: `2026-10-22T0${i}:30:00Z`, distanceKm: 1, maxSpeedKmh: 40 });
  it('yig‘ilganda eng yangi qatorlar ketma-ket; yashirin diqqat qatorlari sanaladi', () => {
    const items = [
      { kind: 'stop' as const, at: '2026-10-22T08:00:00Z', to: '2026-10-22T08:30:00Z', minutes: 30, engineOn: false, lat: 0, lng: 0 },
      ...[6, 5, 4, 3, 2].map(trip),
      { kind: 'stop' as const, at: '2026-10-22T01:00:00Z', to: '2026-10-22T01:30:00Z', minutes: 30, engineOn: true, lat: 0, lng: 0 },
    ];
    const shown = collapseTimeline(items, false);
    expect(shown).toEqual(items.slice(0, 5));
    expect(hiddenNotableCount(items, false)).toBe(1);
    expect(collapseTimeline(items, true)).toHaveLength(7);
    expect(hiddenNotableCount(items, true)).toBe(0);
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

describe('overspeedText', () => {
  const t = (key: string, p?: Record<string, string | number>) =>
    `${key}|${Object.entries(p ?? {}).map(([k, v]) => `${k}=${v}`).join(',')}`;
  it('chegara HODISA paytidagisi (detail), hozirgi sozlama emas', () => {
    // 12 m/s ≈ 43 km/soat, o'sha paytda chegara 40 edi.
    expect(overspeedText(t, { event: 'overspeed', speed: 12, detail: '40' })).toBe(
      'vehicles.event.overspeedAt|speed=43,limit=40',
    );
  });
  it('chegarasi yozilmagan hodisa — faqat tezlik; boshqa hodisa — null', () => {
    expect(overspeedText(t, { event: 'overspeed', speed: 12, detail: null })).toBe('vehicles.playback.kmh|speed=43');
    expect(overspeedText(t, { event: 'powerCut', speed: 12 })).toBeNull();
  });
});
