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
      join(__dirname, '..', '..', '..', '..', 'mobile', 'src', 'features', 'payroll', 'EmployeeAccountView.tsx'),
      'utf8',
    );
    expect(web).toContain('allowedPaymentKinds(');
    expect(mob).toContain('allowedPaymentKinds(');
    // Mobil ilgari ro'yxatni qo'lda yozardi.
    expect(mob).not.toContain("{ value: 'advance', label:");
  });
});

describe('oylikdan ortig‘i — avans (backend ko‘zgusi)', () => {
  it('backenddagi splitSalaryPayment bilan bir xil natija', async () => {
    const { splitSalaryPayment } = await import('./payment-kinds');
    expect(splitSalaryPayment(820_914, 498_333)).toEqual({ salary: 498_333, advance: 322_581 });
    expect(splitSalaryPayment(498_333, 498_332.6)).toEqual({ salary: 498_333, advance: 0 });
    expect(splitSalaryPayment(100_000, 0)).toEqual({ salary: 0, advance: 100_000 });
  });

  it('web va mobil to‘lov oynasi bo‘linishni oldindan aytadi', () => {
    for (const rel of [
      '../../components/finance/RecordEmployeePaymentDialog.tsx',
      '../../../../mobile/src/features/payroll/EmployeeAccountView.tsx',
    ]) {
      const src = readFileSync(join(__dirname, rel), 'utf8');
      expect(src).toContain('splitSalaryPayment(');
      expect(src).toContain('payroll.accounts.payDialog.splitHint');
    }
    // To'lov kuni ro'yxati «Oylik» chegarasini uzatadi.
    const payday = readFileSync(join(__dirname, '../../pages/PaydayPage.tsx'), 'utf8');
    expect(payday).toMatch(/due: payRow\.salaried/);
  });
});

describe('to‘lov turlari — oylik kuni va yakuniy hisob', () => {
  const monthly = { rhythm: 'monthly', salaried: true };

  it('oylik uchun pul qolmagan (to‘lov kunidan oldin) — faqat avans', () => {
    // «Oylik» tanlansa ham server hammasini avansga aylantirardi.
    expect(allowedPaymentKinds({ payout: { ...monthly, due: 0 }, reimbursable: 0 })).toEqual([
      'advance',
    ]);
    expect(
      allowedPaymentKinds({ payout: { ...monthly, due: 500_000 }, reimbursable: 0 }),
    ).toEqual(['advance', 'settlement']);
    // Eski javob (`due` yo'q) — avvalgidek.
    expect(allowedPaymentKinds({ payout: monthly, reimbursable: 0 })).toEqual([
      'advance',
      'settlement',
    ]);
  });

  it('ishdan ketgan xodim — avans YO‘Q, faqat yakuniy hisob', () => {
    expect(
      allowedPaymentKinds({
        payout: { ...monthly, due: 0 },
        reimbursable: 0,
        leftOn: '2026-09-24',
      }),
    ).toEqual(['settlement']);
  });

  it('web va mobil oynasi yakuniy hisobni biladi', () => {
    const web = readFileSync(
      join(__dirname, '../../components/finance/RecordEmployeePaymentDialog.tsx'),
      'utf8',
    );
    expect(web).toContain('leftOn,');
    expect(web).toContain("t('payroll.accounts.kindFinal')");
    const mobile = readFileSync(
      join(__dirname, '../../../../mobile/src/features/payroll/EmployeeAccountView.tsx'),
      'utf8',
    );
    expect(mobile).toContain('allowedPaymentKinds({ payout, reimbursable, leftOn })');
  });
});

describe('xarajatni qaytarish — Chiqim ro‘yxatidan ham', () => {
  const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

  it('Chiqim qatoridagi «Qaytarish» xodim hisobiga oyna ochiq holda olib boradi', () => {
    const expenses = read('../../pages/finance/ExpensesPage.tsx');
    expect(expenses).toContain('/users/${e.payerId}?tab=account&reimburse=');
    // Summa — SHU xarajatni yopadigan (taqsimot eng eskisidan).
    expect(expenses).toContain('e.reimburseToClose');
    const account = read('../../components/payroll/EmployeeAccountPanel.tsx');
    expect(account).toContain("params.get('reimburse')");
    expect(account).toContain("type: 'reimbursement'");
  });

  it('hisob sahifasidagi qator tugmasi ham yopadigan summani taklif qiladi', () => {
    const view = read('../../components/payroll/AccountStatementView.tsx');
    expect(view).not.toContain('actions.onReimburse!(row.remainingDue!)');
    expect(view).toContain('row.reimburseToClose ?? row.remainingDue!');
  });
});
