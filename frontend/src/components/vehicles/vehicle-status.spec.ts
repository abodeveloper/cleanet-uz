import { describe, expect, it } from 'vitest';
import type { Vehicle } from '@/modules/driver-tracking';
import { matchesVehicleFilter, vehicleStatus } from './vehicle-status';

const t = ((key: string) => key) as never;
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
});
