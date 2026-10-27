import { describe, expect, it } from 'vitest';
import type { Vehicle } from '../types';
import {
  matchesVehicleFilter,
  sinceText,
  vehicleDurationText,
  vehicleStatus,
} from './vehicle-status';

const t = ((key: string, p?: Record<string, unknown>) =>
  p ? `${key}:${JSON.stringify(p)}` : key) as never;
const NOW = Date.parse('2026-10-22T10:00:00Z');
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const tracker = (installedAt: string) => ({
  uniqueId: '1',
  simPhone: null,
  installedAt,
  lastMessageAt: null,
  offlineSince: null,
  powerCutAt: null,
  batteryLevel: null,
});
const base: Vehicle = {
  id: 'v',
  name: 'Damas',
  plateNumber: null,
  archivedAt: null,
  tracker: null,
  driver: null,
  last: null,
};

describe('vehicleStatus', () => {
  it('trackersiz mashina — oddiy holat, «diqqat» EMAS', () => {
    const s = vehicleStatus(t, base, NOW);
    expect(s.state).toBe('noTracker');
    expect(s.attention).toBe(false);
    expect(matchesVehicleFilter('attention', s)).toBe(false);
  });

  it('ulanmoqda: birinchi sutkada normal, undan keyin diqqat', () => {
    const fresh = { ...base, tracker: tracker(ago(30)) };
    const stale = { ...base, tracker: tracker(ago(25 * 60)) };
    expect(vehicleStatus(t, fresh, NOW).attention).toBe(false);
    expect(vehicleStatus(t, stale, NOW).attention).toBe(true);
  });

  it('yurib turgan edi va signal uzildi — diqqat', () => {
    const v = {
      ...base,
      tracker: tracker(ago(600)),
      last: { lat: 41, lng: 69, speed: 12, course: null, ignition: true, recordedAt: ago(30) },
    };
    expect(vehicleStatus(t, v, NOW)).toMatchObject({ state: 'lost', attention: true });
  });

  it('to‘xtab turibdi — oxirgi signal emas, holat muddati', () => {
    const v = {
      ...base,
      tracker: tracker(ago(600)),
      // Oxirgi nuqta hozir kelgan, lekin to'xtash 2 soat oldin boshlangan.
      last: { lat: 41, lng: 69, speed: 0, course: null, ignition: false, recordedAt: ago(0) },
      motionSince: ago(120),
    };
    const s = vehicleStatus(t, v, NOW);
    expect(s.state).toBe('parked');
    // Voqealar kabi: boshlangan soat (Toshkent) va davomiylik.
    expect(s.detail).toContain('vehicles.sinceAt');
    expect(s.detail).toContain('"time":"13:00"');
    expect(s.detail).toContain('duration.h');
    expect(s.detail).not.toContain('ago.');
  });

  it('motionSince yo‘q — «hozir» deb yolg‘on aytmaydi', () => {
    const v = {
      ...base,
      tracker: tracker(ago(600)),
      last: { lat: 41, lng: 69, speed: 0, course: null, ignition: false, recordedAt: ago(0) },
    };
    const s = vehicleStatus(t, v, NOW);
    expect(s.state).toBe('parked');
    expect(s.detail).toBe('');
  });
});

describe('sinceText', () => {
  it('beri — oldin emas', () => {
    expect(sinceText(t, 0)).toBe('vehicles.since.now');
    expect(sinceText(t, 12)).toBe('vehicles.since.minutes:{"count":12}');
    expect(sinceText(t, 125)).toBe('vehicles.since.hours:{"count":2}');
  });
});

describe('vehicleDurationText', () => {
  it('null — noma’lum', () => expect(vehicleDurationText(t, null)).toBe('—'));
  it('daqiqa', () => expect(vehicleDurationText(t, 12)).toContain('duration.m'));
  it('butun soatda daqiqa yozilmaydi', () => expect(vehicleDurationText(t, 120)).toContain('duration.h:'));
  it('oy miqyosida 10 soatdan oshsa yaxlitlanadi', () => {
    expect(vehicleDurationText(t, 64 * 60 + 32, true)).toBe('vehicles.duration.h:{"h":65}');
    expect(vehicleDurationText(t, 64 * 60 + 32)).toContain('duration.hm');
  });
});
