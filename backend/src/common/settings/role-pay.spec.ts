import { UserRole } from '../enums';
import {
  defaultOverrideSide,
  findServiceRateOverride,
  laborSideFromWorkLogRole,
  rolePayFor,
  type LaborSide,
} from './role-pay';

describe('role-pay', () => {
  it('kassir — faqat asosiy maosh, none yo‘q', () => {
    const s = rolePayFor(UserRole.CASHIER);
    expect(s.unitLabor).toBe(false);
    expect(s.driver).toBe(false);
    expect(s.operator).toBe(false);
    expect(s.allowWageNone).toBe(false);
  });

  it('menejer — asosiy + yuvish/qadoqlash', () => {
    const s = rolePayFor(UserRole.MANAGER);
    expect(s.unitLabor).toBe(true);
    expect(s.dualLabor).toBe(true);
    expect(s.allowWageNone).toBe(true);
  });

  it('operator — komissiya, haydovchi — logistika', () => {
    expect(rolePayFor(UserRole.OPERATOR).operator).toBe(true);
    expect(rolePayFor(UserRole.DRIVER).driver).toBe(true);
    expect(rolePayFor(UserRole.WASHER).unitLabor).toBe(true);
  });

  it('override: side mos kelmasa companyga tushadi', () => {
    const rows = [
      { serviceId: 'a', rate: 1000, side: 'wash' as LaborSide },
      { serviceId: 'a', rate: 500, side: 'pack' as LaborSide },
    ];
    expect(
      findServiceRateOverride(rows, 'a', 'wash', UserRole.MANAGER),
    ).toBe(1000);
    expect(
      findServiceRateOverride(rows, 'a', 'pack', UserRole.MANAGER),
    ).toBe(500);
    expect(
      findServiceRateOverride(rows, 'b', 'wash', UserRole.MANAGER),
    ).toBeNull();
  });

  it('eski override (side yo‘q) — default tomonga', () => {
    const rows = [{ serviceId: 'a', rate: 900 }];
    expect(
      findServiceRateOverride(rows, 'a', 'wash', UserRole.MANAGER),
    ).toBe(900);
    expect(
      findServiceRateOverride(rows, 'a', 'pack', UserRole.MANAGER),
    ).toBeNull();
    expect(defaultOverrideSide(UserRole.PACKAGER)).toBe('pack');
    expect(laborSideFromWorkLogRole('packager')).toBe('pack');
  });
});
