import { describe, expect, it } from 'vitest';
import type { VehicleMonthReport } from '../types';
import { shiftMonth, vehicleReportVerdict } from './vehicle-report';

const base = (over: Partial<VehicleMonthReport['totals']> = {}, km = 120): VehicleMonthReport => ({
  month: '2026-10',
  dataFrom: '2026-10-01',
  totals: {
    distanceKm: km,
    movingMinutes: 300,
    idleMinutes: 40,
    engineMinutes: 340,
    unassignedKm: 0,
    overspeed: 0,
    afterHours: 0,
    powerCut: 0,
    ...over,
  },
  vehicles: [
    {
      id: 'v1',
      name: 'Labo',
      plateNumber: null,
      archived: false,
      distanceKm: km,
      movingMinutes: 300,
      idleMinutes: 40,
      engineMinutes: 340,
      unassignedKm: 0,
      activeDays: 5,
      events: { overspeed: 0, afterHours: 0, powerCut: 0 },
    },
  ],
  drivers: [],
});

describe('vehicleReportVerdict', () => {
  it('buzilishsiz oy — «ok»', () => {
    expect(vehicleReportVerdict(base())).toMatchObject({ tone: 'ok', activeVehicles: 1, issues: [] });
  });

  it('buzilish va belgilanmagan yurish — «warn», tartib bilan', () => {
    const v = vehicleReportVerdict(base({ overspeed: 2, unassignedKm: 14.5 }));
    expect(v.tone).toBe('warn');
    expect(v.issues.map((i) => i.key)).toEqual(['overspeed', 'unassigned']);
  });

  it('hech kim yurmagan oy — bo‘sh', () => {
    expect(vehicleReportVerdict(base({}, 0))).toMatchObject({ tone: 'muted', empty: true });
  });
});

describe('shiftMonth', () => {
  it('yil chegarasidan o‘tadi', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });
});
