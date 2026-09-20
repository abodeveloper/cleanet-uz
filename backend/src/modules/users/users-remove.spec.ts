import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Xodim o'chirish — mijoz o'chirish bilan bir xil qoida:
 * ish tarixi bo'lsa BadRequest, kirishni to'xtatish uchun bloklash.
 * Bu guard matnni o'qib tekshiradi: assert va xabar yo'qolsa qizil.
 */
describe('users remove — ish tarixi himoyasi', () => {
  const source = readFileSync(
    join(__dirname, 'users.service.ts'),
    'utf8',
  );

  it("assertUserRemovable chaqiriladi", () => {
    expect(source).toMatch(/await this\.assertUserRemovable\(/);
  });

  it("tarix bor bo'lsa o'chirishni rad etadi", () => {
    expect(source).toContain("Ish tarixi bor xodimni o'chirib bo'lmaydi");
    expect(source).toContain('bloklang');
  });

  it('asosiy ish jadvallarini tekshiradi', () => {
    for (const table of [
      'orders',
      'order_items',
      'order_item_washers',
      'order_item_packagers',
      'order_item_work_logs',
      'order_activity_logs',
      'payroll_entries',
      'payroll_adjustments',
      'employee_payments',
      'staff_liabilities',
      'payments',
      'expenses',
    ]) {
      expect(source).toContain(table);
    }
  });
});
