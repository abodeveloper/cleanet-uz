import { UserRole, StaffPenaltyType } from '../enums';
import {
  manualPenaltyTypesForRole,
  rolesForManualPenalty,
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

  it('lost_item faqat jismoniy ish rollariga', () => {
    // Operator/kassir/rahbar — ofis; yo'qolgan buyum jarimasi ularga
    // yozilmaydi. Selectda ham chiqmasligi shu katalogdan keladi.
    expect(manualPenaltyTypesForRole(UserRole.OPERATOR)).not.toContain(
      StaffPenaltyType.LOST_ITEM,
    );
    expect(manualPenaltyTypesForRole(UserRole.CASHIER)).not.toContain(
      StaffPenaltyType.LOST_ITEM,
    );
    expect(manualPenaltyTypesForRole(UserRole.COMPANY_ADMIN)).not.toContain(
      StaffPenaltyType.LOST_ITEM,
    );
    for (const role of [
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ]) {
      expect(manualPenaltyTypesForRole(role)).toContain(
        StaffPenaltyType.LOST_ITEM,
      );
    }
  });

  it('rolesForManualPenalty lost_item ofis rollarini bermaydi', () => {
    const roles = rolesForManualPenalty(StaffPenaltyType.LOST_ITEM);
    expect(roles).toEqual(
      expect.arrayContaining([
        UserRole.DRIVER,
        UserRole.WASHER,
        UserRole.PACKAGER,
        UserRole.ON_SITE_WASHER,
      ]),
    );
    expect(roles).not.toContain(UserRole.OPERATOR);
    expect(roles).not.toContain(UserRole.CASHIER);
    expect(roles).not.toContain(UserRole.COMPANY_ADMIN);
  });
});
