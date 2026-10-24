import { describe, expect, it } from 'vitest';
import { sinoTrackCommands, vehicleMapState } from './vehicle-state';

const NOW = Date.parse('2026-10-21T10:00:00Z');
const point = (minAgo: number, kmh: number) => ({
  lat: 41.3,
  lng: 69.2,
  speed: kmh / 3.6,
  course: null,
  ignition: null,
  recordedAt: new Date(NOW - minAgo * 60_000).toISOString(),
});

describe('vehicleMapState', () => {
  it('signal yo‘q, yuryapti, turibdi — taxminsiz', () => {
    expect(vehicleMapState(null, NOW)).toBe('none');
    expect(vehicleMapState(point(1, 40), NOW)).toBe('moving');
    expect(vehicleMapState(point(1, 2), NOW)).toBe('parked');
  });

  it('to‘xtab turgan mashina kam yuborishi normal — «uzildi» faqat yurayotganda', () => {
    expect(vehicleMapState(point(5 * 60, 0), NOW)).toBe('parked');
    expect(vehicleMapState(point(30, 50), NOW)).toBe('lost');
    expect(vehicleMapState(point(25 * 60, 0), NOW)).toBe('offline');
  });

  it('bir sutkadan eski «yurib turgan edi» — endi «signal yo‘q»', () => {
    expect(vehicleMapState(point(41 * 60, 50), NOW)).toBe('offline');
  });
});

describe('sinoTrackCommands', () => {
  it('server buyrug‘i manzil va port bilan', () => {
    expect(sinoTrackCommands('185.1.2.3', 5013).server).toBe('8040000 185.1.2.3 5013');
  });
});
