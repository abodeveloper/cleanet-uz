import {
  OrderDiscountType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderType,
} from '../../common/enums';
import type { Order } from '../../entities/order.entity';
import {
  customerFacingStatus,
  formatCustomerOrderDetail,
  formatOrderListLine,
  formatSom,
  statusLabel,
} from './telegram-order-format';

function baseOrder(over: Partial<Order> = {}): Order {
  return {
    orderNumber: 1,
    status: OrderLifecycleStatus.IN_TRANSIT,
    fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
    items: [],
    subtotalAmount: '0',
    totalAmount: '0',
    paidAmount: '0',
    waivedAmount: '0',
    discountType: OrderDiscountType.NONE,
    discountPercent: '0',
    discountValue: '0',
    isUrgent: false,
    orderType: OrderType.STANDARD,
    ...over,
  } as Order;
}

describe('customerFacingStatus', () => {
  it('explains IN_TRANSIT in plain customer language', () => {
    const st = customerFacingStatus(OrderLifecycleStatus.IN_TRANSIT);
    expect(st.title).toBe('Buyurtmangiz olinmoqda');
    expect(st.hint.toLowerCase()).toContain('haydovchi');
    expect(st.title).not.toMatch(/yo['ʻ’']lda/i);
    expect(`${st.title} ${st.hint}`.toLowerCase()).not.toContain('gilam');
  });

  it('uses specialist wording for on-site pending', () => {
    const st = customerFacingStatus(
      OrderLifecycleStatus.PENDING,
      OrderFulfillmentMode.ON_SITE,
    );
    expect(st.title).toContain('Yuvuvchi');
  });

  it('keeps staff label short and internal', () => {
    expect(statusLabel(OrderLifecycleStatus.IN_TRANSIT)).toBe("Yo'lda");
  });

  it('says deliver not pick up when delivery is planned', () => {
    const st = customerFacingStatus(OrderLifecycleStatus.READY_FOR_DELIVERY);
    expect(st.hint.toLowerCase()).toContain('yetkaz');
    expect(st.hint.toLowerCase()).not.toMatch(/olib kel/);
    expect(st.hint.toLowerCase()).toContain('buyurtmangiz');
    expect(st.hint.toLowerCase()).not.toContain('gilam');
  });
});

describe('formatCustomerOrderDetail', () => {
  it('shows customer status block instead of platform jargon', () => {
    const text = formatCustomerOrderDetail(baseOrder());
    expect(text).toContain('Haydovchi yo‘lda');
    expect(text).toContain('Haydovchi');
    expect(text).not.toContain('Joriy holat');
    expect(text).not.toMatch(/Joriy holat:.*Yo['ʻ’']lda/);
  });

  it('explains empty items without fake pricing', () => {
    const text = formatCustomerOrderDetail(baseOrder());
    expect(text).toContain('Haydovchi buyumlarni olganda ro‘yxatga kiritadi');
    expect(text).toContain('Narx hali hisoblanmagan');
    expect(text).not.toContain('<b>Yakuniy summa:</b> 0 so‘m');
  });

  it('shows percent discount; open order remainder is NOT debt', () => {
    const text = formatCustomerOrderDetail(
      baseOrder({
        status: OrderLifecycleStatus.PACKAGED,
        items: [
          {
            shortId: 'a1',
            itemStatus: OrderLifecycleStatus.PACKAGED,
            service: { name: 'Gilam', unitType: 'sq_meter', pricePerUnit: '10000' },
            width: '2',
            length: '3',
            area: '6',
            quantity: 1,
            serviceId: 's1',
          } as never,
        ],
        subtotalAmount: '300000',
        totalAmount: '270000',
        paidAmount: '100000',
        waivedAmount: '0',
        discountType: OrderDiscountType.PERCENT,
        discountPercent: '10',
        discountValue: '0',
      }),
    );
    expect(text).toContain('Chegirma (10%)');
    expect(text).toContain('−30 000 so‘m');
    // Ochiq buyurtma: qoldiq topshirilganda to'lanadi — «Qarz» emas
    // («Hisobim» dagi qoida bilan bir xil).
    expect(text).toContain('To‘lanadi: <b>170 000 so‘m</b>');
    expect(text).not.toContain('Qarz');
    expect(text).toContain('Xizmatlar jami: 300 000 so‘m');
    // Hisob — karta (blockquote) ichida.
    expect(text).toMatch(/<blockquote>Xizmatlar jami/);
  });

  // Mijozga kechish alohida «Kechish/Списано» qatori EMAS — chegirmaga
  // qo'shiladi va «Yakuniy summa» undan KEYIN: chek yuqoridan pastga mos
  // keladi. Ilgari «Kechish» Yakuniy summa ustida turib, unga kirmas edi.
  it('kechish chegirmaga qo‘shiladi — chek yuqoridan pastga mos', () => {
    const text = formatCustomerOrderDetail(
      baseOrder({
        status: OrderLifecycleStatus.READY_FOR_DELIVERY,
        items: [
          {
            shortId: 'b1',
            itemStatus: OrderLifecycleStatus.PACKAGED,
            service: { name: 'Gilam', unitType: 'piece', pricePerUnit: '100000' },
            quantity: 1,
            serviceId: 's2',
          } as never,
        ],
        subtotalAmount: '100000',
        totalAmount: '100000',
        paidAmount: '0',
        waivedAmount: '20000',
        discountType: OrderDiscountType.NONE,
      }),
    );
    expect(text).toContain('Qo‘shimcha chegirma: −20 000 so‘m');
    expect(text).toContain('Yakuniy summa: <b>80 000 so‘m</b>');
    expect(text).toContain('80 000 so‘m');
    expect(text).not.toMatch(/Kechish|Kechildi|Списано|Kechirish/);
  });

  it('shows unit rate on measured and pending items', () => {
    const text = formatCustomerOrderDetail(
      baseOrder({
        status: OrderLifecycleStatus.QUEUED,
        orderType: OrderType.EXPRESS,
        items: [
          {
            shortId: 'a1',
            itemStatus: OrderLifecycleStatus.QUEUED,
            service: {
              name: 'Gilam yuvish',
              unitType: 'sq_meter',
              pricePerUnit: '11000',
            },
            width: '3',
            length: '4',
            area: '12',
            quantity: 1,
            serviceId: 's1',
          } as never,
          {
            shortId: 'a2',
            itemStatus: OrderLifecycleStatus.QUEUED,
            service: {
              name: 'Gilam yuvish',
              unitType: 'sq_meter',
              pricePerUnit: '11000',
            },
            quantity: 1,
            serviceId: 's1',
          } as never,
        ],
        subtotalAmount: '132000',
        totalAmount: '125400',
        paidAmount: '10000',
        discountType: OrderDiscountType.PERCENT,
        discountPercent: '5',
        servicePriceOverrides: [{ serviceId: 's1', unitPrice: '11000' }],
      }),
    );
    expect(text).toMatch(/11 000 so‘m\/m²/);
    expect(text).toContain('o‘lcham kutilmoqda');
    expect(text).toContain('— <b>132 000 so‘m</b>');
    expect(text).toContain('Chegirma (5%)');
    // Progress sarlavhada; pastki footer yo‘q — Hisobga yopishmasin.
    expect(text).toContain('<b>Buyumlar</b> (0/2 yuvildi)');
    expect(text).not.toContain('buyum yuvishdan o‘tdi');
    // Tezkor — Buyurtma #N dan keyin, bo‘sh qator bilan.
    expect(text).toMatch(/Buyurtma №\u00a01<\/b>\n<i>Tezkor xizmat<\/i>/);
    // `=` faqat buyum ko‘paytmasida; Hisobda `:`.
    // Summa nom yonida, isboti (o'lcham × narx) ostida.
    expect(text).toMatch(/<b>132 000 so‘m<\/b>\n<i>[^<]*× 11 000 so‘m\/m²<\/i>/);
    expect(text).toMatch(/Xizmatlar jami: /);
  });

  it('shows agreed discount and rate before any measure', () => {
    const text = formatCustomerOrderDetail(
      baseOrder({
        status: OrderLifecycleStatus.QUEUED,
        items: [
          {
            shortId: 'c1',
            itemStatus: OrderLifecycleStatus.QUEUED,
            service: {
              name: 'Gilam yuvish',
              unitType: 'sq_meter',
              pricePerUnit: '12000',
            },
            quantity: 1,
            serviceId: 's1',
          } as never,
        ],
        subtotalAmount: '0',
        totalAmount: '0',
        paidAmount: '10000',
        discountType: OrderDiscountType.PERCENT,
        discountPercent: '5',
        servicePriceOverrides: [{ serviceId: 's1', unitPrice: '11000' }],
      }),
    );
    expect(text).toContain('Kelishilgan shartlar');
    expect(text).toContain('Chegirma');
    expect(text).toContain('5%');
    expect(text).toMatch(/11 000 so‘m\/m²/);
    expect(text).toContain('To‘langan (avans)');
    expect(text).toContain('10 000 so‘m');
    expect(text).not.toContain('<b>Yakuniy summa:</b> 0 so‘m');
  });

  it('shows delivered time not scheduled when completed', () => {
    const text = formatCustomerOrderDetail(
      baseOrder({
        status: OrderLifecycleStatus.COMPLETED,
        deliveryScheduledAt: new Date('2026-09-20T15:50:00.000Z'),
        deliveredAt: new Date('2026-09-12T14:30:00.000Z'),
        items: [
          {
            shortId: 'd1',
            itemStatus: OrderLifecycleStatus.COMPLETED,
            service: { name: 'Gilam', unitType: 'piece', pricePerUnit: '50000' },
            quantity: 1,
            serviceId: 's2',
          } as never,
        ],
        subtotalAmount: '50000',
        totalAmount: '50000',
        paidAmount: '40000',
        customer: {
          debtDueAt: new Date('2026-09-20T13:00:00.000Z'),
        } as never,
      }),
    );
    // «Topshirilgan» — o'zi olib ketgan mijozga ham to'g'ri.
    expect(text).toContain('Topshirilgan vaqt');
    expect(text).not.toContain('Yetkazish vaqti');
    expect(text).toMatch(/19:30/); // 14:30 UTC → Tashkent
    expect(text).toContain('Qarz');
    // Muddat KUN bo'yicha kiritiladi (`type="date"`) — soatsiz, yopilish
    // xabaridagi yorliq bilan bir xil.
    expect(text).toContain('To‘lash muddati');
    expect(text).toContain('20-sentabr');
  });

  it('subtracts kechish when computing debt', () => {
    const text = formatCustomerOrderDetail(
      baseOrder({
        status: OrderLifecycleStatus.COMPLETED,
        deliveredAt: new Date('2026-09-12T14:30:00.000Z'),
        items: [
          {
            shortId: 'e1',
            itemStatus: OrderLifecycleStatus.COMPLETED,
            service: { name: 'Gilam', unitType: 'piece', pricePerUnit: '50000' },
            quantity: 1,
            serviceId: 's2',
          } as never,
        ],
        subtotalAmount: '228250',
        totalAmount: '216838',
        paidAmount: '160000',
        waivedAmount: '1838',
        discountType: OrderDiscountType.PERCENT,
        discountPercent: '5',
      }),
    );
    // Manbasi bilan: 5% chegirma va kechish alohida, kechish AYNAN bazadagidek.
    expect(text).toContain('Chegirma (5%): −11 412 so‘m');
    expect(text).toContain('Qo‘shimcha chegirma: −1 838 so‘m');
    expect(text).toContain('Yakuniy summa: <b>215 000 so‘m</b>');
    expect(text).not.toMatch(/Kechish|Списано/);
    // 215 000 − 160 000 = 55 000 (kechishni qarzga qo‘shmasin)
    expect(text).toContain('Qarz');
    expect(text).toContain('55 000 so‘m');
    expect(text).not.toContain('56 838 so‘m');
    expect(text).toMatch(/muddatidan kechiktirmay to‘lang/i);
  });
});

describe('bo‘sh buyumlar — holatga qarab', () => {
  it('bekor qilingan, buyumsiz — «Buyumlar» va «Hisob» yo‘q, qachon bekor qilingani bor', () => {
    const text = formatCustomerOrderDetail(
      baseOrder({ status: OrderLifecycleStatus.CANCELLED, cancelledAt: new Date('2026-11-20T09:20:00Z') } as Partial<Order>),
    );
    expect(text).not.toContain('Buyumlar');
    expect(text).not.toContain('Hisob');
    expect(text).not.toContain('olganda');
    expect(text).toContain('bekor qilindi');
  });

  it('joyida yuvish — usta o‘lchaydi', () => {
    const text = formatCustomerOrderDetail(
      baseOrder({ status: OrderLifecycleStatus.PENDING, fulfillmentMode: OrderFulfillmentMode.ON_SITE }),
    );
    expect(text).toContain('Usta kelgach');
  });

  it('mijoz o‘zi olib keladi — tsexda o‘lchaymiz', () => {
    const text = formatCustomerOrderDetail(
      baseOrder({ status: OrderLifecycleStatus.PENDING, pickupMode: 'customer' } as Partial<Order>),
    );
    expect(text).toContain('bizga olib kelganingizda');
  });
});

describe('formatOrderListLine', () => {
  it('holat buyurtmaning o‘zidan — bosqichlar bilan bir', () => {
    // Haydovchi yo'lda, gilam hali mijozda.
    expect(formatOrderListLine(baseOrder())).toContain('Haydovchi yo‘lda');
    // Gilam mashinada — «Olib ketildi» (ilgari «Buyurtmangiz olinmoqda» edi).
    const inVan = formatOrderListLine(baseOrder({ pickupInVanAt: new Date() } as Partial<Order>));
    expect(inVan).toContain('Olib ketildi');
    expect(inVan).not.toContain('olinmoqda');
  });

  it('o‘zi olib ketadigan mijozga «yetkazamiz» demaydi', () => {
    const line = formatOrderListLine(
      baseOrder({
        status: OrderLifecycleStatus.READY_FOR_DELIVERY,
        deliveryMode: 'customer',
      } as Partial<Order>),
    );
    expect(line).toContain('Olib ketishga tayyor');
  });
});

describe('formatSom', () => {
  it('formats with thin spaces', () => {
    expect(formatSom(150000)).toBe('150 000 so‘m');
  });
});

describe('Telegram date timezone', () => {
  it('shows Tashkent time not UTC for promisedAt', () => {
    // 13:00 UTC = 18:00 Tashkent
    const utc = new Date('2026-09-13T13:00:00.000Z');
    const text = formatCustomerOrderDetail(
      baseOrder({
        status: OrderLifecycleStatus.READY_FOR_DELIVERY,
        promisedAt: utc,
        deliveryScheduledAt: null,
      }),
    );
    expect(text).toMatch(/18:00/);
    expect(text).not.toMatch(/13:00/);
  });
});
