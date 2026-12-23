import { readFileSync } from 'fs';
import { join } from 'path';
import { LedgerAccount } from '../../common/enums';
import { PayrollAdjustmentType } from '../../entities/payroll-adjustment.entity';
import { isSystemAdjustment } from '../payroll/adjustment-removal';
import { TOPIC_BY_TYPE } from '../notifications/notification-topics';

/**
 * Kamomad — HOLAT emas, ISH. Ilgari farq yozilardi-yu, undan keyin u bilan
 * ishlaydigan hech narsa yo'q edi: yopishlar ro'yxati, rahbarga xabar,
 * foyda-zarardagi qator va javobgarlikka bog'lanish. Guard shu to'rttasi
 * jimgina uzilib qolmasligini tekshiradi.
 */
describe('Kun yopishdagi kamomad bilan ishlash', () => {
  const read = (p: string) => readFileSync(join(__dirname, p), 'utf8');
  const close = read('cash-close.service.ts');
  const reports = read('reports.service.ts');
  const payroll = read('../payroll/payroll.service.ts');
  const places = read('../ledger/money-places.service.ts');

  it('rahbar kassasi kunlik YOPILMAYDI — yopish faqat sexdagi kassalar uchun', () => {
    const save = close.slice(close.indexOf('  async save('), close.indexOf('  async reopen('));
    expect(save).toContain('place.kind !== MoneyPlaceKind.CASH_DRAWER');
    expect(save).toContain('Rahbar kassasi kunlik yopilmaydi');
    // Rahbar sahifani ochganda o'z cho'ntagi emas, sexdagi kassa ochiladi.
    const resolve = close.slice(close.indexOf('  private async resolvePlace('), close.indexOf('  private mainPlaceId('));
    expect(resolve).toContain('this.mainPlaceId(manager, companyId)');
  });

  it('farq bilan yopishda sabab MAJBURIY — qaror serverda', () => {
    const save = close.slice(close.indexOf('  async save('), close.indexOf('  async reopen('));
    expect(save).toContain('!record.note');
    expect(save).toContain('farq sababini izohga yozing');
  });

  it('farq bilan yopilganda rahbarga xabar ketadi va mavzuga bog‘langan', () => {
    const save = close.slice(close.indexOf('  async save('), close.indexOf('  async reopen('));
    expect(save).toContain('notifyCashCloseDifference(');
    expect(places).toContain("'cash_close_shortage'");
    expect(TOPIC_BY_TYPE.cash_close_shortage).toBe('cashbox');
    expect(TOPIC_BY_TYPE.cash_close_surplus).toBe('cashbox');
  });

  it('yopishlar tarixi: yopilmagan kunlar ham, undirilgan jarima ham qaytadi', () => {
    const fn = close.slice(close.indexOf('  async history('), close.indexOf('  private async penaltyTotals('));
    expect(fn).toContain("status: 'unclosed'");
    expect(fn).toContain('penaltyTotal');
    // Bekor qilingan jarima yig'indiga kirmaydi (payroll qoidasi).
    expect(close).toContain("a.cancelled_at IS NULL");
  });

  it('kamomad foyda-zararga kiradi', () => {
    const pnl = reports.slice(reports.indexOf('  async getPnl('), reports.indexOf('  async getPnl(') + 12000);
    expect(pnl).toContain('await cashDifference(');
    expect(pnl).toContain('revenue - totalExpenses - cashNet');
    // «Asosiy ko'rsatkichlar» ham shu foydani aytadi, oldingi davr bilan birga.
    expect(reports).toContain('revenue - expenses - cashNet');
    expect(reports).toContain('prevRevenue - prevExpenses - prevCashNet');
    const query = read('../../common/utils/cash-difference.query.ts');
    expect(query).toContain(`account = '${LedgerAccount.CASH_OVER_SHORT}'`);
    expect(query).toContain('SUM(debit - credit)');
  });

  it('jarima yopishga bog‘lanadi: faqat kamomadli kunga va faqat jarima', () => {
    expect(payroll).toContain('Bu kun kamomad bilan yopilmagan');
    expect(payroll).toContain('Kamomadga faqat jarima bog‘lanadi');
  });

  it('yopishga bog‘langan jarima o‘chirilmaydi — bekor qilinadi (iz qolsin)', () => {
    expect(
      isSystemAdjustment({ type: PayrollAdjustmentType.PENALTY, cashCloseId: 'x' }),
    ).toBe(true);
    expect(isSystemAdjustment({ type: PayrollAdjustmentType.PENALTY, penaltyType: null })).toBe(false);
  });
});
