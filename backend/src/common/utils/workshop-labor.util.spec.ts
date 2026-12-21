import { UserRole } from '../enums';
import {
  hasSecondJob,
  type WorkshopJobs,
  canPerformPackLabor,
  canPerformWashLabor,
  isPackTeamEligibleRole,
  isWashTeamEligibleRole,
  resolveWorkshopLaborSide,
  visibleWashLines,
  workshopActingRoles,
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
    expect(resolveWorkshopLaborSide(UserRole.MANAGER, null, 'drying')).toBe(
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
  const w = (role: UserRole, workshopJobs: WorkshopJobs | null = null) => ({
    role,
    workshopJobs,
  });
  const lines = ['a', 'b'];

  it('belgilanmagan — lavozimining ishi hamma bo‘limda; bo‘sh — hech qaysi', () => {
    expect(workshopSidesOf(w(UserRole.WASHER))).toEqual(['wash']);
    expect(
      workshopSidesOf(w(UserRole.PACKAGER, { wash: ['a'], pack: 'all' })),
    ).toEqual(['pack', 'wash']);
    // Faqat dazmollaydi yoki lavozimidan boshqa ishni qiladi.
    expect(workshopSidesOf(w(UserRole.PACKAGER, {}))).toEqual([]);
    expect(workshopSidesOf(w(UserRole.WASHER, { pack: 'all' }))).toEqual([
      'pack',
    ]);
    expect(hasSecondJob(w(UserRole.WASHER, { pack: 'all' }))).toBe(true);
    expect(hasSecondJob(w(UserRole.WASHER))).toBe(false);
    expect(workshopSidesOf(w(UserRole.MANAGER, { wash: 'all' }))).toEqual([]);
  });

  it('bo‘lim har ish uchun alohida; egasiz bo‘lim shu ishni qiladigan hammaga', () => {
    const me = w(UserRole.WASHER, { wash: ['a'], pack: ['b'] });
    const packer = w(UserRole.PACKAGER, { pack: ['a'] });
    expect(
      visibleWashLines(w(UserRole.WASHER), 'wash', [me], lines),
    ).toBeNull();
    // «b» da yuvadigan odam yo'q.
    expect(visibleWashLines(me, 'wash', [me, packer], lines)).toEqual(lines);
    expect(visibleWashLines(me, 'pack', [me, packer], lines)).toEqual(['b']);
    const other = w(UserRole.WASHER, { wash: ['b'] });
    expect(visibleWashLines(me, 'wash', [me, other], lines)).toEqual(['a']);
    // Ruxsati yo'q ish — bo'lim egasiz bo'lsa ham ko'rinmaydi.
    expect(visibleWashLines(packer, 'wash', [packer], lines)).toEqual([]);
    expect(visibleWashLines(packer, 'wash', [packer], [])).toEqual([]);
  });
});

describe('workshopActingRoles — ruxsat, qoida va rejada ish rollari', () => {
  it('belgilanmagan xodim — asosiy ishi', () => {
    expect(workshopActingRoles({ role: UserRole.PACKAGER })).toEqual([
      UserRole.PACKAGER,
    ]);
  });

  it('ham yuvadi, ham qadoqlaydi — ikkala rol, asosiysi birinchi', () => {
    expect(
      workshopActingRoles({
        role: UserRole.WASHER,
        workshopJobs: { wash: 'all', pack: ['l1'] },
      }),
    ).toEqual([UserRole.WASHER, UserRole.PACKAGER]);
  });

  it('asosiy ishi yuvish, lekin faqat qadoqlaydi — faqat qadoqlash', () => {
    expect(
      workshopActingRoles({
        role: UserRole.WASHER,
        workshopJobs: { pack: 'all' },
      }),
    ).toEqual([UserRole.PACKAGER]);
  });

  it('faqat dazmol — asosiy ishi bilan qoladi', () => {
    expect(
      workshopActingRoles({ role: UserRole.WASHER, workshopJobs: {} }),
    ).toEqual([UserRole.WASHER]);
  });

  it("tsexdan tashqari rol — o'zi", () => {
    expect(workshopActingRoles({ role: UserRole.DRIVER })).toEqual([
      UserRole.DRIVER,
    ]);
  });
});
