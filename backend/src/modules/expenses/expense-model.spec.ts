import { readFileSync } from 'fs';
import { join } from 'path';
import { expenseMessageKey, expenseRecipients } from './expense-notification';

/**
 * Chiqim modeli (`docs/agents/money/cash-model.md`, 2–4-qoida) qaytib buzilmasin:
 * - pulni USHLAB TURGAN odam yozsa — darhol o'tadi; boshqa yozsa — beruvchi
 *   «Pul berildi» deydi (bitta qoida, rahbar ham, operator ham);
 * - cho'ntak chiqimi — rahbar tasdig'i (qarz qarori);
 * - rahbar KEYIN ko'rib chiqadi, kassa hisobiga ta'sir qilmaydi;
 * - yopilgan kun naqdiga tegilmaydi — tuzatish farqni izohlaydi.
 */
const src = (rel: string) => readFileSync(join(__dirname, '..', '..', rel), 'utf8');
const svc = src('modules/expenses/expenses.service.ts');
const between = (a: string, b: string) => svc.slice(svc.indexOf(a), svc.indexOf(b));

describe('Chiqim holati — bitta qoida', () => {
  it('korxona puli: ushlab turgan odam — darhol, aks holda «kassadan berilishi kutilmoqda»', () => {
    const fn = between('  private async statusFor(', '  /** «Kassadan berilishi kutilmoqda» — kim beradi');
    expect(fn).toContain('this.holdsCash(manager, companyId, expense.sourcePlaceId, user)');
    // Cho'ntak chiqimi — tasdiqlash huquqi (qarz qarori).
    expect(fn).toContain('return canApprove ? ExpenseStatus.APPROVED : ExpenseStatus.PENDING;');
  });

  it('kassir ishlaydigan kassada rahbar ham «ushlab turgan» emas', () => {
    const fn = between('  private async holdsCash(', '  /**\n   * Chiqim holati');
    // 0-qoida: kassir bor-yo'qligiga qaramaydi — rahbar umumiy kassani ushlamaydi.
    expect(fn).toContain('return !isCashierHeld(place, user);');
  });

  it('rahbarning tasdiqlash eshigi korxona puli chiqimini «Pul berildi» qoidasiga yuboradi', () => {
    const review = svc.slice(svc.indexOf('  private async review('));
    expect(review.slice(0, 1500)).toContain('return this.cashAck(id, status === ExpenseStatus.APPROVED, reason, user);');
  });

  it('«Pul berildi»: yozgan odam o‘zi emas, pulni ushlab turgan odam; rad etishda sabab', () => {
    const fn = between('  async cashAck(', '  async listCashAcks(');
    expect(fn).toContain('e.createdById === user.userId');
    expect(fn).toContain('this.holdsCash(manager, companyId, e.sourcePlaceId, user)');
    expect(fn).toContain('Rad etish sababini yozing');
  });

  it('izoh tuzatilsa holat o‘zgarmaydi; pul tomoni o‘zgarsa — qayta hal qilinadi', () => {
    const upd = between('  async update(', '  async remove(');
    expect(upd).toContain('if (cashAfter !== cashBefore) {');
    expect(upd).toContain('this.statusFor(manager, companyId, expense, user, canApprove)');
    expect(upd).toContain('if (cashAfter !== cashBefore || expense.status !== statusBefore)');
    expect(src('modules/payroll/payroll.service.ts')).toContain('if (moneyKey(saved) !== moneyBefore)');
  });

  it('rahbarning qizil navbati — faqat cho‘ntak chiqimi', () => {
    expect(svc).toContain('where: { companyId, status: ExpenseStatus.PENDING, paidBy: ExpensePaidBy.EMPLOYEE },');
  });

  it('xabar: kutayotgani pulni beradiganlarga, cho‘ntagi — tasdiqlovchiga', () => {
    expect(expenseMessageKey('cash_ack', false)).toBe('expense_cash_ack');
    expect(
      expenseRecipients('cash_ack', { approverIds: ['c1'], createdById: 'a', payerId: null, actorId: 'a' }),
    ).toEqual(['c1']);
  });
});

describe('Rahbar KEYIN ko‘rib chiqadi', () => {
  const fn = between('  async check(', '  /** Menga kelgan «kassadan berilishi kutilmoqda»');

  it('xato yozuv: kun ochiq — pul qaytadi; yopilgan — naqdga tegilmaydi', () => {
    expect(fn).toContain('this.ledgerService.closedRecordAt(manager, companyId, e.sourcePlaceId, e.spentAt)');
    expect(fn).toContain('e.voidedCloseId = closed?.id ?? null;');
    expect(fn).toContain('allowClosedDay: !!closed');
  });

  it('xato yozuv va asossiz sarfda sabab majburiy', () => {
    expect(fn).toContain("if (result !== 'ok' && !text)");
  });
});

describe('Yopilgan kunni tuzatish — naqdga tegmaydi', () => {
  const ledger = src('modules/ledger/ledger.service.ts');

  it('kechroq yozilgan chiqim/oylik kassa farqini izohlaydi, bekor qilingan xato — teskarisi', () => {
    expect(ledger).toContain('ep.cashCloseId\n          ? { account: LedgerAccount.CASH_OVER_SHORT, credit: amount }');
    expect(ledger).toMatch(/e\.cashCloseId\s*\?[\s\S]{0,120}CASH_OVER_SHORT, credit: amount/);
    expect(ledger).toContain('if (e.status === ExpenseStatus.REJECTED && e.voidedCloseId)');
  });

  it('tuzatish o‘sha kassaga, sanoqdan oldingi vaqt bilan; kassani boshqaradigan odam', () => {
    const fn = ledger.slice(ledger.indexOf('  async closeCorrectionTarget('), ledger.indexOf('  async resyncExpense('));
    expect(fn).toContain('canManagePlace(place, user)');
    expect(fn).toContain('at: LedgerService.closeExplainedAt(record)');
    expect(ledger).toContain('new Date(record.closedAt!).getTime() - 1000');
  });

  it('kun qayta ochilsa tuzatishlar oddiy yozuvga qaytadi', () => {
    const close = src('modules/reports/cash-close.service.ts');
    const reopen = close.slice(close.indexOf('  async reopen('), close.indexOf('  private async build('));
    expect(reopen).toContain('e.cashCloseId = null;');
    expect(reopen).toContain('e.voidedCloseId = null;');
    expect(reopen).toContain('p.cashCloseId = null;');
  });

  it('daftar tekshiruvi tuzatishlarni hisobga oladi', () => {
    expect(ledger).toContain('-Number(diffRow?.total ?? 0) - Number(shiftRow?.total ?? 0) - corrOut + corrIn');
  });
});
