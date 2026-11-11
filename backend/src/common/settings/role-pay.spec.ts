import { UserRole } from '../enums';
import {
  convertBaseWage,
  defaultOverrideSide,
  defaultWageType,
  isWageTypeAllowed,
  findServiceRateOverride,
  laborSideFromWorkLogRole,
  rolePayFor,
  isPayrollStaff,
  type LaborSide,
} from './role-pay';

describe('role-pay', () => {
  it('kassir — faqat asosiy maosh (kunlik stavka), none yo‘q', () => {
    const s = rolePayFor(UserRole.CASHIER);
    expect(s.unitLabor).toBe(false);
    expect(s.driver).toBe(false);
    expect(s.operator).toBe(false);
    expect(s.wageTypes).toEqual(['daily_fixed', 'daily']);
  });

  it('menejer — faqat asosiy maosh (sexda ishlamaydi, nazorat qiladi)', () => {
    const s = rolePayFor(UserRole.MANAGER);
    expect(s.unitLabor).toBe(false);
    expect(s.dualLabor).toBe(false);
    expect(s.wageTypes).toEqual(['daily_fixed', 'daily']);
  });

  it('operator — komissiya, haydovchi — logistika', () => {
    expect(rolePayFor(UserRole.OPERATOR).operator).toBe(true);
    expect(rolePayFor(UserRole.DRIVER).driver).toBe(true);
    expect(rolePayFor(UserRole.WASHER).unitLabor).toBe(true);
  });

  it('hammada KUNLIK stavka — oylik (oklad) hech bir rolda yo‘q', () => {
    // Foydalanuvchi: «oylik degan tushunchani olib tashlaymiz — hamma
    // kunlik oklad oladi, faqat ishlasa ham, ishlamasa ham yoziladimi».
    for (const role of Object.values(UserRole)) {
      expect(isWageTypeAllowed(role, 'monthly')).toBe(false);
    }
    for (const role of [
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
      UserRole.DRIVER,
    ]) {
      expect(isWageTypeAllowed(role, 'daily')).toBe(true);
      expect(isWageTypeAllowed(role, 'daily_fixed')).toBe(true);
      expect(isWageTypeAllowed(role, 'none')).toBe(true);
      expect(defaultWageType(role)).toBe('daily');
    }
    // Ofis — ikkala rejim tanlanadi, odatiy «har kuni» (buyurtma tushishi
    // operatorga bog'liq emas; loqayd menejerga «ish kuni» ixtiyoriy).
    for (const role of [
      UserRole.OPERATOR,
      UserRole.MANAGER,
      UserRole.CASHIER,
      UserRole.COMPANY_ADMIN,
    ]) {
      expect(isWageTypeAllowed(role, 'daily_fixed')).toBe(true);
      expect(isWageTypeAllowed(role, 'daily')).toBe(true);
      expect(defaultWageType(role)).toBe('daily_fixed');
    }
    expect(isWageTypeAllowed(UserRole.CASHIER, 'none')).toBe(false);
    expect(isWageTypeAllowed(UserRole.OPERATOR, 'none')).toBe(true);
  });

  it('eski oklad «har kuni» stavkaga aylantiriladi (÷ 30 kalendar kun)', () => {
    expect(
      convertBaseWage(
        { wageType: 'monthly', baseMonthly: 3_000_000, dailyRate: 0 },
        UserRole.WASHER,
      ),
    ).toEqual({ wageType: 'daily_fixed', baseMonthly: 0, dailyRate: 100_000 });
    expect(
      convertBaseWage(
        { wageType: 'none', baseMonthly: 0, dailyRate: 0 },
        UserRole.CASHIER,
      ),
    ).toEqual({ wageType: 'daily_fixed', baseMonthly: 0, dailyRate: 0 });
    // Ruxsat etilgan tur — o'zgarmaydi (ikkala kunlik rejim hamma rolda).
    expect(
      convertBaseWage(
        { wageType: 'daily', baseMonthly: 0, dailyRate: 90_000 },
        UserRole.CASHIER,
      ),
    ).toBeNull();
  });

  it('override: side mos kelmasa companyga tushadi', () => {
    const rows = [
      { serviceId: 'a', rate: 1000, side: 'wash' as LaborSide },
      { serviceId: 'a', rate: 500, side: 'pack' as LaborSide },
    ];
    expect(findServiceRateOverride(rows, 'a', 'wash', UserRole.MANAGER)).toBe(
      1000,
    );
    expect(findServiceRateOverride(rows, 'a', 'pack', UserRole.MANAGER)).toBe(
      500,
    );
    expect(
      findServiceRateOverride(rows, 'b', 'wash', UserRole.MANAGER),
    ).toBeNull();
  });

  it('eski override (side yo‘q) — default tomonga', () => {
    const rows = [{ serviceId: 'a', rate: 900 }];
    expect(findServiceRateOverride(rows, 'a', 'wash', UserRole.MANAGER)).toBe(
      900,
    );
    expect(
      findServiceRateOverride(rows, 'a', 'pack', UserRole.MANAGER),
    ).toBeNull();
    expect(defaultOverrideSide(UserRole.PACKAGER)).toBe('pack');
    expect(laborSideFromWorkLogRole('packager')).toBe('pack');
  });
});

describe('isPayrollStaff — rahbar ish haqi olmaydi', () => {
  it('korxona rahbari va super admin — ish haqi hisoblanmaydi', () => {
    expect(isPayrollStaff(UserRole.COMPANY_ADMIN)).toBe(false);
    expect(isPayrollStaff(UserRole.SUPER_ADMIN)).toBe(false);
    expect(isPayrollStaff(null)).toBe(false);
  });

  it('qolgan lavozimlar — hisoblanadi', () => {
    for (const role of [
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.DRIVER,
      UserRole.ON_SITE_WASHER,
    ]) {
      expect(isPayrollStaff(role)).toBe(true);
    }
  });

  it('hisob va reja shu qoidaga bo‘ysunadi (manba matni)', () => {
    const src = require('fs').readFileSync(
      require('path').resolve(__dirname, '../../modules/payroll/payroll.service.ts'),
      'utf8',
    ) as string;
    expect(src).toMatch(/const ensure = [\s\S]{0,400}isPayrollStaff\(userById\.get\(id\)\?\.role\)/);
    expect(src).toMatch(/async updateCompensationPlan[\s\S]{0,600}isPayrollStaff\(worker\.role\)/);
  });
});
