import { describe, expect, it } from 'vitest';
import { deviceNeedsAttention, vehicleAttention } from './vehicle-attention';

const NOW = Date.parse('2026-10-24T10:00:00Z');
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const vehicle = (o: {
  lastMin?: number;
  kmh?: number;
  powerCutMin?: number | null;
  battery?: number | null;
  offlineMin?: number | null;
} = {}) => ({
  tracker: {
    uniqueId: '8160528336',
    simPhone: null,
    installedAt: ago(100_000),
    lastMessageAt: ago(o.lastMin ?? 1),
    offlineSince: o.offlineMin != null ? ago(o.offlineMin) : null,
    powerCutAt: o.powerCutMin != null ? ago(o.powerCutMin) : null,
    batteryLevel: o.battery ?? null,
  },
  last: { lat: 41, lng: 69, speed: (o.kmh ?? 0) / 3.6, course: null, ignition: null, recordedAt: ago(o.lastMin ?? 1) },
});

describe('vehicleAttention — faktdan, taxminsiz', () => {
  it('signal bor — muammo yo‘q', () => {
    expect(vehicleAttention(vehicle(), NOW)).toBeNull();
    expect(vehicleAttention(vehicle({ lastMin: 5 * 60 }), NOW)).toBeNull(); // turibdi, sutka ichida
  });

  it('jimlikdan oldin quvvat uzilgan — birinchi o‘rinda', () => {
    expect(vehicleAttention(vehicle({ lastMin: 30 * 60, powerCutMin: 30 * 60 + 5 }), NOW)?.kind).toBe('powerCut');
    expect(vehicleAttention(vehicle({ lastMin: 30, kmh: 50, powerCutMin: 31 }), NOW)?.kind).toBe('powerCut');
  });

  it('eski quvvat uzilishi bugungi jimlikni tushuntirmaydi', () => {
    expect(vehicleAttention(vehicle({ lastMin: 30 * 60, powerCutMin: 5 * 24 * 60 }), NOW)?.kind).toBe('noSignal');
  });

  it('yurib turganida uzildi; batareya past; boshqa sabab — SIM', () => {
    expect(vehicleAttention(vehicle({ lastMin: 30, kmh: 50 }), NOW)?.kind).toBe('lostMoving');
    expect(vehicleAttention(vehicle({ lastMin: 30 * 60, battery: 8 }), NOW)).toEqual({ kind: 'lowBattery', level: 8 });
    expect(vehicleAttention(vehicle({ lastMin: 30 * 60, offlineMin: 29 * 60 }), NOW)).toEqual({
      kind: 'noSignal',
      since: ago(29 * 60),
    });
  });
});

describe('deviceNeedsAttention', () => {
  it('faqat muammo bo‘lsa ochiq', () => {
    expect(deviceNeedsAttention(vehicle(), NOW)).toBe(false);
    expect(deviceNeedsAttention(vehicle({ offlineMin: 10 }), NOW)).toBe(true);
    expect(deviceNeedsAttention(vehicle({ battery: 10 }), NOW)).toBe(true);
    expect(deviceNeedsAttention(vehicle({ powerCutMin: 60 }), NOW)).toBe(true);
    expect(deviceNeedsAttention(vehicle({ powerCutMin: 3 * 24 * 60 }), NOW)).toBe(false);
  });
});
