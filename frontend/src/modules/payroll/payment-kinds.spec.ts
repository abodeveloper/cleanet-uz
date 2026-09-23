import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { allowedPaymentKinds, defaultPaymentKind } from './payment-kinds';

/**
 * To'lov turlari ro'yxati — web, mobil va server uchun BITTA qoida.
 *
 * Ilgari qoida faqat web oynasining ichida yozilgan edi: mobil ekran
 * uchala turni doim ko'rsatar va odatiysi «Avans» edi, server esa hech
 * narsani tekshirmasdi. Kunlik xodimga avans tushunchasi YO'Q — uning
 * qoldig'i ishlab topilgan pul.
 */
describe('to‘lov turlari — yagona qoida', () => {
  const salaried = { rhythm: 'monthly', salaried: true };
  const daily = { rhythm: 'daily', salaried: false };

  it('oklad xodimda «Avans | Oylik»', () => {
    expect(allowedPaymentKinds({ payout: salaried, reimbursable: 0 })).toEqual([
      'advance',
      'settlement',
    ]);
  });

  it('kunlik va «faqat ish» xodimda avans YO‘Q', () => {
    expect(allowedPaymentKinds({ payout: daily, reimbursable: 0 })).toEqual([
      'settlement',
    ]);
    expect(
      allowedPaymentKinds({
        payout: { rhythm: 'weekly', salaried: false },
        reimbursable: 0,
      }),
    ).toEqual(['settlement']);
  });

  it('xarajat qaytarish faqat qaytariladigani bo‘lsa (yoki tahrirda)', () => {
    expect(
      allowedPaymentKinds({ payout: daily, reimbursable: 50_000 }),
    ).toContain('reimbursement');
    expect(
      allowedPaymentKinds({
        payout: daily,
        reimbursable: 0,
        current: 'reimbursement',
      }),
    ).toContain('reimbursement');
  });

  it('eski «Avans» yozuvini TAHRIRLASH mumkin qoladi', () => {
    // Aks holda qator ekrandan g'oyib bo'lar va kassir uni tuzata olmasdi.
    expect(
      allowedPaymentKinds({ payout: daily, reimbursable: 0, current: 'advance' }),
    ).toContain('advance');
  });

  it('odatiy tanlov — ro‘yxatning birinchisi', () => {
    expect(defaultPaymentKind(['settlement', 'reimbursement'])).toBe('settlement');
    expect(defaultPaymentKind([])).toBe('settlement');
  });

  it('web va mobil ikkalasi ham shu qoidani chaqiradi', () => {
    const web = readFileSync(
      join(__dirname, '..', '..', 'components', 'finance', 'RecordEmployeePaymentDialog.tsx'),
      'utf8',
    );
    const mob = readFileSync(
      join(__dirname, '..', '..', '..', '..', 'mobile', 'app', 'payroll', 'accounts', '[workerId].tsx'),
      'utf8',
    );
    expect(web).toContain('allowedPaymentKinds(');
    expect(mob).toContain('allowedPaymentKinds(');
    // Mobil ilgari ro'yxatni qo'lda yozardi.
    expect(mob).not.toContain("{ value: 'advance', label:");
  });
});
