import { OrderDiscountType } from '../../common/enums';
import { customerDiscountLines } from './telegram-order-format';

/**
 * Chek / bot / Kabinet chegirma qatorlari aksiya bilan: qo'lda chegirma va
 * aksiya qo'shilmaydi (kattasi) — chekdagi qatorlar yig'indisi jami
 * chegirmaga teng bo'lishi shart (`docs/agents/orders/promotions.md`).
 */
const base = {
  subtotalAmount: '200000.00',
  paidAmount: '0.00',
  waivedAmount: '0.00',
  discountType: OrderDiscountType.NONE,
  discountPercent: '0',
  discountValue: '0',
};

describe('mijoz chegirma qatorlari — aksiya', () => {
  it('aksiyasiz — avvalgidek foiz qatori', () => {
    expect(
      customerDiscountLines({
        ...base,
        discountPercent: '10',
        totalAmount: '180000.00',
      }),
    ).toEqual([{ kind: 'percent', percent: 10, amount: 20000 }]);
  });

  it("aksiya yutgan — qo'lda chegirma chekka chiqmaydi", () => {
    // Qo'lda 5% (10 000) bor, aksiya 40 000 — aksiya qo'llangan.
    const lines = customerDiscountLines({
      ...base,
      discountPercent: '5',
      totalAmount: '160000.00',
      promoDiscountAmount: '40000.00',
    });
    expect(lines).toEqual([{ kind: 'amount', amount: 40000 }]);
  });

  it("aksiya + keyin berilgan kechish — ikki qator, yig'indi to'g'ri", () => {
    const lines = customerDiscountLines({
      ...base,
      totalAmount: '160000.00',
      waivedAmount: '5000.00',
      promoDiscountAmount: '40000.00',
    });
    expect(lines).toEqual([
      { kind: 'amount', amount: 40000 },
      { kind: 'extra', amount: 5000 },
    ]);
  });

  it('aksiya + bonus — bonus oxirgi qator, yig‘indi jami chegirmaga teng', () => {
    // 200 000 − aksiya 40 000 = 160 000; bonusdan 30 000 → 130 000.
    const lines = customerDiscountLines({
      ...base,
      totalAmount: '130000.00',
      promoDiscountAmount: '40000.00',
      bonusAmount: '30000.00',
    });
    expect(lines).toEqual([
      { kind: 'amount', amount: 40000 },
      { kind: 'bonus', amount: 30000 },
    ]);
  });

  it('faqat bonus — bitta «Bonusdan» qatori', () => {
    expect(
      customerDiscountLines({ ...base, totalAmount: '190000.00', bonusAmount: '10000.00' }),
    ).toEqual([{ kind: 'bonus', amount: 10000 }]);
  });
});
