import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: avans PENDING mijoz yakunlashini to‘smasin.
 *
 * Avans — haydovchi↔kassa majburiyati; mijoz allaqachon to‘lagan.
 * Yetkazishni / sexdan berishni / ofis yopishini «kutilayotgan to‘lov bor»
 * deb to‘sish mijozni jazolanardi. To‘siq faqat yakuniy (ORDER) PENDING.
 */
describe('avans PENDING — mijoz yakunlashini to‘smaydi', () => {
  const src = readFileSync(join(__dirname, 'payments.service.ts'), 'utf8');

  const helperStart = src.indexOf(
    'private async assertNoPendingOrderSettlement(',
  );
  const helper = src.slice(
    helperStart,
    src.indexOf('private async creditPaymentIfNeeded(', helperStart),
  );

  it('yordamchi faqat ORDER tipini tekshiradi', () => {
    expect(helperStart).toBeGreaterThan(-1);
    expect(helper).toContain('PaymentType.ORDER');
    expect(helper).toContain('PaymentStatus.PENDING');
    expect(helper).not.toContain('PaymentType.ADVANCE');
  });

  it('yakunlash oqimlari yordamchini chaqiradi', () => {
    const collectFrom = src.slice(
      src.indexOf('async collectFromCustomer('),
      src.indexOf('async collectAdvance('),
    );
    expect(collectFrom).toContain('assertNoPendingOrderSettlement');

    const atCounter = src.slice(
      src.indexOf('async collectAtCounter('),
      src.indexOf('/**\n   * Avans qoldiq summadan'),
    );
    expect(atCounter).toContain('assertNoPendingOrderSettlement');

    const complete = src.slice(
      src.indexOf('async completeOrder('),
      src.indexOf('async refundPayment('),
    );
    expect(complete).toContain('assertNoPendingOrderSettlement');
    expect(complete).toContain(
      "Haydovchi to'lov qabul qilgan — avval kassada tasdiqlang",
    );
  });

  it('collectAdvance hali ham HAR QANDAY PENDING ni to‘sadi', () => {
    const advance = src.slice(
      src.indexOf('async collectAdvance('),
      src.indexOf('private async assertAdvanceCollectionWindow('),
    );
    expect(advance).toContain('status: PaymentStatus.PENDING');
    expect(advance).not.toContain('this.assertNoPendingOrderSettlement');
    expect(advance).not.toContain('type: PaymentType.ORDER');
  });
});
