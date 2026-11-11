import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isWageTypeAllowed, rolePayFor } from './role-pay';

/**
 * Asosiy maosh — HAMMADA kunlik stavka (backend `common/settings/role-pay.ts`
 * ko'zgusi). Rahbar faqat QACHON yozilishini tanlaydi: har kuni
 * (`daily_fixed`) yoki faqat ish qilingan kuni (`daily`). Oklad (oylik)
 * yo'q — foydalanuvchi: «oylik degan tushunchani olib tashlaymiz, hamma
 * kunlik oklad oladi, ishlasa ham ishlamasa ham yoziladimi — shu».
 */
describe('maosh turi rolga qarab', () => {
  it('hech bir rolda oylik yo‘q; sex/maydonda odatiy — ish kuni, ofisda — har kuni', () => {
    for (const role of ['washer', 'packager', 'on_site_washer', 'driver']) {
      expect(rolePayFor(role).wageTypes).toEqual(['daily', 'daily_fixed', 'none']);
    }
    for (const role of ['operator']) {
      expect(rolePayFor(role).wageTypes).toEqual(['daily_fixed', 'daily', 'none']);
    }
    // Menejer sexda ishlamaydi — «faqat ish» (0 so'm) yo'q.
    for (const role of ['manager', 'cashier', 'company_admin']) {
      expect(rolePayFor(role).wageTypes).toEqual(['daily_fixed', 'daily']);
    }
    for (const role of ['washer', 'operator', 'manager', 'cashier', 'company_admin']) {
      expect(isWageTypeAllowed(role, 'monthly')).toBe(false);
    }
  });

  it('backend ro‘yxati bilan bir xil', () => {
    const root = resolve(__dirname, '../../../..');
    const backend = readFileSync(
      resolve(root, 'backend/src/common/settings/role-pay.ts'),
      'utf8',
    );
    expect(backend).toContain(
      "const FIELD_WAGES: readonly WageKind[] = ['daily', 'daily_fixed', 'none'];",
    );
    expect(backend).toContain(
      "const OFFICE_WAGES: readonly WageKind[] = ['daily_fixed', 'daily', 'none'];",
    );
    expect(backend).toContain("wageTypes: ['daily_fixed', 'daily'],");
    // Hech bir rolda oklad tanlanmaydi.
    expect(backend).not.toMatch(/wageTypes: \[[^\]]*'monthly'/);
  });

  it('reja oynasida — ikki kunlik rejim, oylik yo‘q', () => {
    const root = resolve(__dirname, '../../..');
    const dialog = readFileSync(
      resolve(root, 'src/components/payroll/CompensationPlanDialog.tsx'),
      'utf8',
    );
    expect(dialog).toContain('baseWageOf(');
    expect(dialog).toContain("compensationPlan.mode.");
    expect(dialog).toContain('compensationPlan.mode.monthlyApprox');
    expect(dialog).not.toContain("label={t('compensationPlan.baseMonthly')}");
    expect(dialog).not.toContain('allowWageNone');
  });
});

describe('korxona rahbari — xodim emas, egasi', () => {
  const root = resolve(__dirname, '../../../..');
  const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

  it('«Xodimlar» hisobotida rahbar yo‘q (web va server)', () => {
    expect(read('frontend/src/pages/reports/ReportsWorkforcePage.tsx')).not.toContain(
      'company_admin',
    );
    const service = read('backend/src/modules/reports/reports.service.ts');
    const list = service.slice(
      service.indexOf('async getWorkforce('),
      service.indexOf('const staff = await this.userRepo.find', service.indexOf('async getWorkforce(')),
    );
    expect(list).not.toContain('UserRole.COMPANY_ADMIN,');
  });

  it('menejer tabi bor, «Ish haqi» ustuni ikki marta chizilmaydi', () => {
    const page = read('frontend/src/pages/reports/ReportsWorkforcePage.tsx');
    expect(page).toContain('role === "manager"');
    expect(page).toMatch(/comparePayments"\)\s*: null;/);
    expect(read('backend/src/modules/reports/reports.service.ts')).toMatch(
      /UserRole\.CASHIER,[\s\S]{0,120}UserRole\.MANAGER,/,
    );
  });

  it('rahbar sahifasida natija, ish kunlari, davomat va ish davri yo‘q', () => {
    const page = read('frontend/src/pages/UserDetailPage.tsx');
    expect(page).toContain('isPayrollStaff(user.role)');
    expect(page).toContain('withWorkDays={subjectIsStaff}');
    expect(page).toMatch(/subjectIsStaff \? \(\s*<EmploymentCard/);
    expect(page).toMatch(/attendanceEnabled &&\s*subjectIsStaff/);
  });

  it('server: mukofot, maosh, reja va cho‘ntak chiqimi rahbarga yopiq', () => {
    const payroll = read('backend/src/modules/payroll/payroll.service.ts');
    expect(payroll).toMatch(/async recordAdjustment[\s\S]{0,400}assertPayrollRecipient\(worker\)/);
    expect(payroll).toMatch(/async recordPayment[\s\S]{0,400}assertPayrollRecipient\(worker\)/);
    expect(read('backend/src/modules/payroll/rate-change/pay-rate-change.service.ts')).toContain(
      'isPayrollStaff(worker.role)',
    );
    expect(read('backend/src/modules/expenses/expenses.service.ts')).toContain(
      'isPayrollStaff(payer.role)',
    );
  });
});
