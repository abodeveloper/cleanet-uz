import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: NAQD BERILGAN MUKOFOT — BITTA AMAL, IKKI QATOR.
 *
 * «Mukofot yozildi va darhol berildi» bitta ish, lekin hisobda ikkita
 * yozuv qoldiradi: mukofotning o'zi (+qoldiq) va xodim to'lovi
 * (−qoldiq). Ular ajralib ketsa hisob yolg'on gapiradi:
 *
 * - to'lov yolg'iz TAHRIRLANSA — mukofot 50 000 bo'lib «naqd berilgan»
 *   deb turar, aslida 30 000 berilgan bo'lardi; turi almashtirilsa
 *   qator «Avans» bo'lib, mukofot bilan bog'lanishi yolg'onga aylanardi;
 * - to'lov yolg'iz O'CHIRILSA — mukofot jimgina «hisobga yozilgan»ga
 *   aylanardi, hech qayerda izohsiz;
 * - mukofot o'chirilganda to'lov QOLIB KETSA — xodimga berilgan pul
 *   sababsiz osilib qolardi.
 *
 * Shuning uchun manba — MUKOFOT: to'lov unga bog'langan
 * (`employee_payment_id`) va faqat u orqali o'chadi. Tekshiruv
 * SERVERDA, tugmani yashirish himoya emas.
 */
describe('naqd berilgan mukofot — mukofot bilan to‘lov bog‘langan', () => {
  const service = readFileSync(
    join(__dirname, 'payroll.service.ts'),
    'utf8',
  );
  const entity = readFileSync(
    join(__dirname, '..', '..', 'entities', 'payroll-adjustment.entity.ts'),
    'utf8',
  );

  const fn = (name: string) => {
    const start = service.indexOf(`async ${name}(`);
    expect(start).toBeGreaterThan(-1);
    const next = service.indexOf('\n  async ', start + 1);
    return service.slice(start, next === -1 ? undefined : next);
  };

  it('xodim to‘lovi MIJOZ to‘lovidan alohida ustunda', () => {
    // Bitta ustun ikkala jadvalga tashqi kalit bo'la olmaydi — ilgari
    // naqd mukofot shu sababdan umuman saqlanmasdi.
    expect(entity).toContain("name: 'employee_payment_id'");
    expect(entity).toContain('employeePaymentId: string | null');
    expect(entity).toContain('() => EmployeePayment');
    // `payment_id` mijoz to'lovi uchun qoladi (Click/terminal farqi).
    expect(entity).toContain('() => Payment');
  });

  it('naqd mukofot to‘lovni AYNAN shu ustunga bog‘laydi', () => {
    const record = fn('recordAdjustment');
    expect(record).toContain('employeePaymentId = payment.id');
    // Eski xato shakl qaytib kelmasin.
    expect(record).not.toMatch(/\bpaymentId = payment\.id/);
  });

  it('mukofot o‘chirilsa to‘lov ham o‘chadi', () => {
    const del = fn('deleteAdjustment');
    expect(del).toContain('adj.employeePaymentId');
    expect(del).toContain('manager.delete(EmployeePayment');
    expect(del).toContain('LedgerRefType.EMPLOYEE_PAYMENT');
  });

  it('to‘lovni yolg‘iz tahrirlash va o‘chirish TAQIQLANGAN', () => {
    expect(service).toContain('assertPaymentNotLinkedToAdjustment');
    for (const name of ['updatePayment', 'deletePayment']) {
      expect(fn(name)).toContain(
        'this.assertPaymentNotLinkedToAdjustment(manager, companyId, id)',
      );
    }
    // Tekshiruv AYNAN bog'lanish ustuni bo'yicha bo'lsin.
    const guard = service.slice(
      service.indexOf('private async assertPaymentNotLinkedToAdjustment('),
    );
    expect(guard.slice(0, 600)).toContain('employeePaymentId: paymentId');
  });

  it('naqd to‘lov cho‘ntak chiqimlari taqsimotini yangilaydi', () => {
    // `reallocate` to'lov TURIGA qaramaydi — xodimga berilgan har qanday
    // pul chiqimni qoplaydi. Ikkala tomonda ham chaqirilishi shart,
    // aks holda «Qoplab beriladigan» eski qiymatda qotib qolardi.
    expect(fn('recordAdjustment')).toContain('this.reimbursements.reallocate');
    expect(fn('deleteAdjustment')).toContain('this.reimbursements.reallocate');
  });
});
