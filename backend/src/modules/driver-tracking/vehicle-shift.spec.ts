import { dutyDateOf } from './driver-duty';
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

/**
 * Mashina navbati BITTA qoida bilan yopiladi: «Mashinani topshirdim» ham,
 * davomatdagi «Ishdan ketdim» ham `closeOpenVehicleShift` ni chaqiradi —
 * ikkinchi nusxa yozilsa biri «savol qayta chiqsin» qismini unutardi.
 */
describe('mashina navbatini yopish — bitta joyda', () => {
  it('davomatda o‘zi belgilagan ketish navbatni yopadi', () => {
    const src = read('attendance/attendance.service.ts');
    expect(src).toMatch(/direction === 'out' && !resumed\)[\s\S]{0,80}closeOpenVehicleShift\(/);
    // «Kechasi haydovchida qoladi» mashina «Ishdan ketdim» da yopilmasin.
    expect(src).toMatch(/closeOpenVehicleShift\([^)]*'dayEnd'\)/);
  });

  it('«Topshirish» ham o‘sha funksiyadan', () => {
    const src = read('driver-tracking/vehicle-assignment.service.ts');
    const release = src.slice(src.indexOf('async release('), src.indexOf('async cancelRequest('));
    expect(release).toContain('closeOpenVehicleShift(');
  });
});

describe('ish kuni sanasi', () => {
  it('04:00 da almashadi', () => {
    expect(dutyDateOf(new Date('2026-11-03T02:00:00+05:00'))).toBe('2026-11-02');
    expect(dutyDateOf(new Date('2026-11-03T09:00:00+05:00'))).toBe('2026-11-03');
  });
});
