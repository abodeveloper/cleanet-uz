import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Maosh TURI rolga bog'liq (`common/settings/role-pay.ts` → `wageTypes`):
 * sex/maydon xodimi — kunlik yoki faqat ish, kassir/rahbar — faqat oylik,
 * operator — oylik yoki faqat ish. Qaror SERVERDA, uch eshikda:
 * reja tahriri, yangi xodim rejasi va rol o'zgarishi.
 */
describe('maosh turi rolga qarab', () => {
  const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');
  const payroll = read('payroll.service.ts');
  const users = read('../users/users.service.ts');

  it('reja tahriri ruxsat etilmagan turni RAD etadi (jimgina almashtirmaydi)', () => {
    const start = payroll.indexOf('applyPlanDto(');
    const body = payroll.slice(start, payroll.indexOf('\n  }\n', start));
    expect(body).toContain('isWageTypeAllowed(worker.role, dto.wageType)');
    expect(body).toContain('throw new BadRequestException');
    expect(body).not.toContain('allowWageNone');
  });

  // Sozlanmagan reja «faqat ish bo'yicha» (ish tarifi bor rolda): kunlik
  // tur 0 stavka bilan yozilsa oyna hech kim tanlamagan «Asosiy maosh va
  // ish» ni ko'rsatardi.
  it('yangi (sozlanmagan) reja initialWageType dan boshlanadi', () => {
    expect(payroll).toMatch(
      /newPlanFor[\s\S]*?initialWageType\(worker\.role\)/,
    );
    expect(users).toMatch(/syncPlanBase[\s\S]*?initialWageType\(role\)/);
  });

  it('rol o‘zgarsa maosh turi aylantiriladi — yagona eshikdan', () => {
    expect(users).toContain('convertBaseWage(');
    expect(users).toMatch(
      /convertBaseWage\([\s\S]*?this\.payrollService\.updateCompensationPlan\(/,
    );
  });
});
