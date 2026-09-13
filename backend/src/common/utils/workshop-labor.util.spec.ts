import { UserRole } from '../enums';
import {
  canPerformPackLabor,
  canPerformWashLabor,
  isPackTeamEligibleRole,
  isWashTeamEligibleRole,
  resolveWorkshopLaborSide,
} from './workshop-labor.util';

describe('workshop-labor', () => {
  it('menejer yuvish va qadoqlash amallarini qila oladi', () => {
    expect(canPerformWashLabor(UserRole.MANAGER)).toBe(true);
    expect(canPerformPackLabor(UserRole.MANAGER)).toBe(true);
    expect(isWashTeamEligibleRole(UserRole.MANAGER)).toBe(true);
    expect(isPackTeamEligibleRole(UserRole.MANAGER)).toBe(true);
  });

  it('operator sexda ishlamaydi', () => {
    expect(canPerformWashLabor(UserRole.OPERATOR)).toBe(false);
    expect(canPerformPackLabor(UserRole.OPERATOR)).toBe(false);
  });

  it('menejer department bilan tomonni aniqlaydi', () => {
    expect(resolveWorkshopLaborSide(UserRole.MANAGER, 'wash')).toBe('wash');
    expect(resolveWorkshopLaborSide(UserRole.MANAGER, 'pack')).toBe('pack');
    expect(resolveWorkshopLaborSide(UserRole.MANAGER, null, 'queued')).toBe(
      'wash',
    );
    expect(resolveWorkshopLaborSide(UserRole.MANAGER, null, 'packaging')).toBe(
      'pack',
    );
    expect(resolveWorkshopLaborSide(UserRole.MANAGER, null, 'done')).toBeNull();
  });

  it('field rol departmentni e’tiborsiz qoldiradi', () => {
    expect(resolveWorkshopLaborSide(UserRole.WASHER, 'pack')).toBe('wash');
    expect(resolveWorkshopLaborSide(UserRole.PACKAGER, 'wash')).toBe('pack');
  });
});
