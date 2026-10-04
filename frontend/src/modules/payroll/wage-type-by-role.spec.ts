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
    for (const role of ['operator', 'manager']) {
      expect(rolePayFor(role).wageTypes).toEqual(['daily_fixed', 'daily', 'none']);
    }
    for (const role of ['cashier', 'company_admin']) {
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
