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

  it('yangi reja rolning odatiy turidan boshlanadi', () => {
    expect(payroll).toMatch(
      /newPlanFor[\s\S]*?defaultWageType\(worker\.role\)/,
    );
    expect(users).toMatch(/syncPlanBase[\s\S]*?defaultWageType\(role\)/);
  });

  it('rol o‘zgarsa maosh turi aylantiriladi — yagona eshikdan', () => {
    expect(users).toContain('convertBaseWage(');
    expect(users).toMatch(
      /convertBaseWage\([\s\S]*?this\.payrollService\.updateCompensationPlan\(/,
    );
  });
});
