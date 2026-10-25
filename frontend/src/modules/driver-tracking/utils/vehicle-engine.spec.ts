import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { engineGprsCheck, engineSmsCommand, engineStateTone, isEngineBlocked } from './vehicle-engine';
import { buildTimeline } from './vehicle-timeline';

const now = Date.parse('2026-10-24T10:00:00Z');
const iso = (agoMs: number) => new Date(now - agoMs).toISOString();
const vehicle = (speedKmh: number, fixAgo = 30_000, linkAgo = 20_000, offline = false) => ({
  tracker: {
    uniqueId: '8160528336',
    simPhone: null,
    installedAt: iso(86_400_000),
    lastMessageAt: iso(linkAgo),
    offlineSince: offline ? iso(5_000) : null,
    powerCutAt: null,
    batteryLevel: null,
  },
  last: { lat: 41, lng: 69, speed: speedKmh / 3.6, course: null, ignition: null, recordedAt: iso(fixAgo) },
});

describe('engineGprsCheck — backend qoidalarining oynasi', () => {
  it('turgan, ulangan — server orqali', () => {
    expect(engineGprsCheck(vehicle(0), 'stop', true, now).check).toBe('ok');
  });
  it('serverda yoqilmagan / tracker oflayn — faqat SMS', () => {
    expect(engineGprsCheck(vehicle(0), 'stop', false, now).check).toBe('serverOff');
    expect(engineGprsCheck(vehicle(0, 30_000, 20_000, true), 'stop', true, now).check).toBe('offline');
    expect(engineGprsCheck(vehicle(0, 30_000, 10 * 60_000), 'resume', true, now).check).toBe('offline');
  });
  it('sekin — tasdiq bilan, tez — rad, joy eski — rad', () => {
    expect(engineGprsCheck(vehicle(12), 'stop', true, now).check).toBe('moving');
    expect(engineGprsCheck(vehicle(45), 'stop', true, now)).toEqual({ check: 'tooFast', speedKmh: 45 });
    expect(engineGprsCheck(vehicle(0, 6 * 60_000), 'stop', true, now).check).toBe('noFix');
  });
  it('yoqishda tezlik va joy muhim emas', () => {
    expect(engineGprsCheck(vehicle(60, 10 * 60_000), 'resume', true, now).check).toBe('ok');
  });
});

describe('holat va SMS', () => {
  it('bloklangan — qizil; javob kutilayotgan — sariq; oddiy — so‘nik', () => {
    expect(engineStateTone('blocked')).toBe('danger');
    expect(engineStateTone('blockedSms')).toBe('danger');
    expect(engineStateTone('stopPending')).toBe('warning');
    expect(engineStateTone('resumeNoReply')).toBe('warning');
    expect(engineStateTone('normal')).toBe('muted');
    expect(isEngineBlocked('normal')).toBe(false);
    expect(isEngineBlocked(undefined)).toBe(false);
    expect(isEngineBlocked('stopPending')).toBe(true);
  });
  it('ST-901 buyruqlari', () => {
    expect(engineSmsCommand('stop')).toBe('9400000');
    expect(engineSmsCommand('resume')).toBe('9410000');
  });
});

describe('xronologiya', () => {
  it('dvigatel buyrug‘i vaqt bo‘yicha joylashadi', () => {
    const items = buildTimeline({
      trips: [{ from: '2026-10-24T09:00:00Z', to: '2026-10-24T09:30:00Z', distanceKm: 5, maxSpeedKmh: 40 }],
      stops: [],
      events: [],
      engineCommands: [
        { action: 'stop', channel: 'gprs', status: 'confirmed', at: '2026-10-24T08:00:00Z', byName: 'Abbos', reason: 'test', result: null },
      ],
    });
    // Eng yangisi birinchi.
    expect(items.map((i) => i.kind)).toEqual(['trip', 'engine']);
  });
});

describe('ulanish (manba matnidan)', () => {
  const src = (p: string) => readFileSync(join(__dirname, '../../../', p), 'utf8');
  it('tugma huquq bilan, holat esa hammaga', () => {
    const page = src('pages/vehicles/VehicleDetailPage.tsx');
    expect(page).toContain('canControlVehicleEngine(role, perms, allowedActions)');
    const section = src('components/vehicles/VehicleEngineSection.tsx');
    expect(section).toContain('canControl ? (');
  });
  it('backend raqamlari bilan bir xil', () => {
    const rules = readFileSync(
      join(__dirname, '../../../../../backend/src/modules/driver-tracking/vehicle-engine-rules.ts'),
      'utf8',
    );
    expect(rules).toContain('ENGINE_STOPPED_KMH = 5');
    expect(rules).toContain('ENGINE_DEVICE_MAX_KMH = 20');
    expect(rules).toContain('ENGINE_FIX_MAX_AGE_MS = 5 * 60_000');
    expect(rules).toContain('ENGINE_LINK_MAX_AGE_MS = 5 * 60_000');
  });
});
