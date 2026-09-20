import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * «Faqat asosiy maosh» — ish tariflarini xodim bo‘yicha o‘chirish.
 * Guard: ustun, resolve va hisoblash shoxlari yo‘qolmasin.
 */
describe('compensation workRatesEnabled', () => {
  const entity = readFileSync(
    join(__dirname, '../../entities/compensation-plan.entity.ts'),
    'utf8',
  );
  const service = readFileSync(
    join(__dirname, 'payroll.service.ts'),
    'utf8',
  );

  it('entity da work_rates_enabled bor', () => {
    expect(entity).toContain("name: 'work_rates_enabled'");
    expect(entity).toContain('workRatesEnabled');
  });

  it('resolveRates false da o‘zgaruvchini nol qiladi', () => {
    expect(service).toContain('plan?.workRatesEnabled === false');
    expect(service).toContain('workRatesEnabled: false');
  });

  it('hisoblashda snapshot bo‘lsa ham ish haqini o‘tkazib yuboradi', () => {
    expect(service).toContain('if (!rates.workRatesEnabled)');
  });
});
