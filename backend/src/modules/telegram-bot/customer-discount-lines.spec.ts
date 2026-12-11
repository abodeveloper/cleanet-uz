import { OrderDiscountType } from '../../common/enums';
import { customerDiscountLines, customerWorkLines } from './telegram-order-format';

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

describe('qo‘shimcha ishlar alohida hisoblanganda', () => {
  const addonPricing = {
    mode: 'separate' as const,
    discount: false,
    staffPercent: false,
  };

  it('foiz faqat yuvishdan va shunday yoziladi', () => {
    const order = {
      ...base,
      subtotalAmount: '204000.00',
      addonsAmount: '24000.00',
      discountPercent: '10',
      totalAmount: '186000.00',
    };
    expect(customerDiscountLines({ ...order, addonPricing })).toEqual([
      { kind: 'percent', percent: 10, amount: 18000, washOnly: true },
    ]);
  });

  it('ishlar o‘z qatorida; «ichida» hisobida bo‘sh', () => {
    const order = {
      fulfillmentMode: 'workshop',
      serviceAddons: [
        { serviceId: 's', addonId: 'a', name: 'Yig‘ib olish', price: '1000.00', leg: 'pickup' },
        { serviceId: 's', addonId: 'b', name: 'Ilish', price: '5000.00', leg: 'delivery', per: 'piece' },
      ],
      items: ['12', '6'].map((area) => ({
        serviceId: 's',
        area,
        unitPrice: '16000.00',
        itemStatus: 'washed',
        service: { id: 's', unitType: 'sq_meter', pricePerUnit: '15000' },
      })),
    };
    const lines = customerWorkLines({ ...order, addonPricing } as never);
    expect(lines.map((l) => l.sum)).toEqual([18000, 10000]);
    expect(lines[0].label).toContain('Yig‘ib olish · 18 m² ×');
    expect(lines[1].label).toContain('Ilish · 2 dona ×');
    expect(
      customerWorkLines({
        ...order,
        serviceAddons: order.serviceAddons.slice(0, 1),
        addonPricing: null,
      } as never),
    ).toEqual([]);
  });
});
