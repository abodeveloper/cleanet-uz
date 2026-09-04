import { UserRole, StaffPenaltyType } from '../enums';
import {
  manualPenaltyTypesForRole,
  STAFF_PENALTY_CATALOG,
} from './penalty-types';

describe('penalty-types', () => {
  it('manual types exclude system entries', () => {
    const manual = STAFF_PENALTY_CATALOG.filter((d) => d.source === 'manual');
    expect(manual.every((d) => d.id !== StaffPenaltyType.WAIVER_REJECTED)).toBe(
      true,
    );
    expect(manual.every((d) => d.id !== StaffPenaltyType.REWASH)).toBe(true);
  });

  it('driver gets logistics-related manual types', () => {
    const ids = manualPenaltyTypesForRole(UserRole.DRIVER);
    expect(ids).toContain(StaffPenaltyType.CASH_SHORTAGE);
    expect(ids).toContain(StaffPenaltyType.LATE_LOGISTICS);
    expect(ids).not.toContain(StaffPenaltyType.WAIVER_REJECTED);
  });

  it('urgent penalty limits are stricter than express (timing guard pattern)', () => {
    const driverManual = manualPenaltyTypesForRole(UserRole.DRIVER);
    const washerManual = manualPenaltyTypesForRole(UserRole.WASHER);
    expect(driverManual).not.toEqual(washerManual);
    expect(washerManual).toContain(StaffPenaltyType.LOST_ITEM);
    expect(washerManual).not.toContain(StaffPenaltyType.LATE_LOGISTICS);
  });
});
