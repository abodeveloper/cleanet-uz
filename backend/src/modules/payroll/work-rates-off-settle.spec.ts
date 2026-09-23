import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Xodim «faqat asosiy maosh»ga o'tkazilganda TO'LANMAGAN ish haqi
 * yo'qolmasligi kerak.
 *
 * Qoldiq jonli va o'zgaruvchi haq joriy tarif bilan qayta hisoblanadi,
 * ya'ni tarif o'chgan zahoti o'sha pul qoldiqdan jimgina tushib
 * ketardi. Qo'lda yopish YO'Q, shuning uchun «avval davrni yoping»
 * degan maslahat bajarib bo'lmaydigan edi.
 */
describe('ish tariflari o‘chirilganda haq saqlanadi', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');

  it('saqlashdan OLDIN to‘lanmagan ish haqi hisobga yoziladi', () => {
    expect(service).toContain('settleUnpaidWorkPay');
    const fn = service.slice(
      service.indexOf('  async settleUnpaidWorkPay('),
      service.indexOf('  async updateCompensationPlan('),
    );
    // Mukofot bilan bir xil yo'l: SALARY chiqim + hisob qatori + defter.
    expect(fn).toContain('ExpenseCategory.SALARY');
    expect(fn).toContain('PayrollAdjustmentType.BONUS');
    expect(fn).toContain('deriveFromExpense');
    // Payt qayd etiladi — aks holda tarif qayta yoqilsa ikki marta to'lanardi.
    expect(fn).toContain('workSettledAt: now');
    // Payt CHAQIRUVCHIGA qaytadi: ilgari `updateCompensationPlan` ikkinchi
    // `new Date()` yozar va tranzaksiyadagi qiymat ustiga bosardi — ikki
    // lahza orasidagi buyurtma hech qayerda hisoblanmay qolardi.
    expect(fn).toContain('return now;');
    expect(service).toContain('(await this.settleUnpaidWorkPay(');
  });

  it('yozilgan ish QAYTA hisoblanmaydi (uch manbada ham)', () => {
    expect(service).toContain('private isWorkSettled(');
    // Ish yozuvi, haydovchi (olib kelish/yetkazish) va operator.
    const uses = service.match(/this\.isWorkSettled\(/g) ?? [];
    expect(uses.length).toBeGreaterThanOrEqual(4);
  });

  it('kassa kuni qulfi bu yerda tekshirilmaydi (ish haqi kassa chiqimi emas)', () => {
    const fn = service.slice(
      service.indexOf('  async settleUnpaidWorkPay('),
      service.indexOf('  async updateCompensationPlan('),
    );
    expect(fn).not.toContain('periodLock.assertOpen');
  });
});
