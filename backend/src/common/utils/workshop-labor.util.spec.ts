import { UserRole } from '../enums';
import {
  canPerformPackLabor,
  canPerformWashLabor,
  isPackTeamEligibleRole,
  isWashTeamEligibleRole,
  resolveWorkshopLaborSide,
  visibleWashLines,
  workshopSidesOf,
} from './workshop-labor.util';

describe('workshop-labor', () => {
  it('menejer sexda ishlamaydi — faqat nazorat', () => {
    expect(canPerformWashLabor(UserRole.MANAGER)).toBe(false);
    expect(canPerformPackLabor(UserRole.MANAGER)).toBe(false);
    expect(isWashTeamEligibleRole(UserRole.MANAGER)).toBe(false);
    expect(isPackTeamEligibleRole(UserRole.MANAGER)).toBe(false);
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

describe('xodim ishlari va yuvish bo‘limlari', () => {
  const w = (
    role: UserRole,
    washLineIds: string[] = [],
    workshopExtraJobs: ('wash' | 'pack')[] = [],
  ) => ({ role, washLineIds, workshopExtraJobs });

  it('asosiy ish lavozimdan, qo‘shimchasi faqat sex xodimida', () => {
    expect(workshopSidesOf(w(UserRole.WASHER))).toEqual(['wash']);
    expect(workshopSidesOf(w(UserRole.PACKAGER, [], ['wash']))).toEqual([
      'pack',
      'wash',
    ]);
    expect(workshopSidesOf(w(UserRole.MANAGER, [], ['wash']))).toEqual([]);
  });

  it('biriktirilmagan — hammasi; egasiz bo‘lim hammaga ko‘rinadi', () => {
    const me = w(UserRole.WASHER, ['a']);
    const packer = w(UserRole.PACKAGER, ['b']);
    const lines = ['a', 'b'];
    expect(
      visibleWashLines(w(UserRole.WASHER), 'wash', [me], lines),
    ).toBeNull();
    // «b» da faqat qadoqlovchi bor — yuvadigan odam yo'q.
    expect(visibleWashLines(me, 'wash', [me, packer], lines)).toEqual(lines);
    const other = w(UserRole.WASHER, ['b']);
    expect(visibleWashLines(me, 'wash', [me, other], lines)).toEqual(['a']);
    // O'chirilgan bo'lim cheklamaydi.
    expect(
      visibleWashLines(w(UserRole.WASHER, ['x']), 'wash', [], lines),
    ).toBeNull();
  });
});
