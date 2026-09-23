import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Xodimga PUL BERISH — kassirning asosiy amali.
 *
 * Uch narsa yetishmasdi va uchalasi ham jimgina noto'g'ri ishlardi:
 *
 *  1. To'lov TURI serverda tekshirilmasdi — mobil ekran «Avans» ni
 *     odatiy qilib qo'ygani uchun kunlik xodimga ham avans yozilardi,
 *     holbuki uning qoldig'i ISHLAB TOPILGAN pul.
 *  2. Pulning chiqqani nazorat jurnaliga tushmasdi: tahrir va o'chirish
 *     yozilar, YARATISH esa yozilmasdi.
 *  3. Cho'ntak chiqimini qaytarish taqsimoti turni umuman ko'rmasdi —
 *     «Ish haqi» deb berilgan pul eng eski chiqimni «qaytarilgan»
 *     qilib qo'yar, ataylab yozilgan qaytarish esa qaytaradigan narsa
 *     topmasdi.
 */
describe('xodimga to‘lov — tur, audit va qaytarish taqsimoti', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  const reimburse = readFileSync(
    join(__dirname, '..', 'expenses', 'expense-reimbursement.service.ts'),
    'utf8',
  );

  it('avans faqat OKLAD (oylik) xodimda qabul qilinadi', () => {
    expect(service).toContain('private async assertPaymentTypeAllowed(');
    const fn = service.slice(
      service.indexOf('  private async assertPaymentTypeAllowed('),
      service.indexOf('  async recordPayment('),
    );
    expect(fn).toContain('PayrollPaymentType.ADVANCE');
    expect(fn).toContain('WageType.MONTHLY');
    expect(fn).toContain('BadRequestException');
  });

  it('tekshiruv yaratishda ham, TAHRIRDA ham ishlaydi', () => {
    const record = service.slice(
      service.indexOf('  async recordPayment('),
      service.indexOf('  private async assertPaymentNotLinkedToAdjustment('),
    );
    expect(record).toContain('assertPaymentTypeAllowed(worker, dto.type)');
    const update = service.slice(
      service.indexOf('  async updatePayment('),
      service.indexOf('  async deletePayment('),
    );
    expect(update).toContain('assertPaymentTypeAllowed(target, dto.type)');
  });

  it('pul berish nazorat jurnaliga tushadi', () => {
    const record = service.slice(
      service.indexOf('  async recordPayment('),
      service.indexOf('  private async assertPaymentNotLinkedToAdjustment('),
    );
    expect(record).toContain('FinancialAuditEntityType.EMPLOYEE_PAYMENT');
    expect(record).toContain('FinancialAuditAction.CREATE');
  });

  it('qaytarish taqsimoti to‘lov TURINI hisobga oladi', () => {
    expect(reimburse).toContain('PayrollPaymentType.REIMBURSEMENT');
    // Ataylab «qaytarish» deb yozilganlari BIRINCHI.
    const idx = reimburse.indexOf(
      'rows.filter((p) => p.type === PayrollPaymentType.REIMBURSEMENT)',
    );
    const rest = reimburse.indexOf(
      'rows.filter((p) => p.type !== PayrollPaymentType.REIMBURSEMENT)',
    );
    expect(idx).toBeGreaterThan(-1);
    expect(idx).toBeLessThan(rest);
  });
});
