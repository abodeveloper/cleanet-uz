import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  NotificationChannel,
  OrderActivityType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  UserRole,
} from '../../common/enums';
import { OrderActivityEvent } from '../../common/events/order-activity.event';
import { Order } from '../../entities/order.entity';
import { NotificationRouterService } from './notification-router.service';

/**
 * Mijoz yo'li: buyurtmaning har muhim nuqtasida mijoz xabar oladi.
 *
 * Ilgari buyurtma to'liq qadoqlanganda mijozga HECH NARSA bormasdi — u
 * faqat yetkazish rejalashtirilganda bilardi, o'zi olib ketadigan mijoz
 * esa umuman bilmasdi. «Buyurtma tayyor» xabari ham buyum hodisasidan
 * chiqardi va bir nechta buyum birga qadoqlansa N marta ketardi.
 */
function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 'order-1',
    orderNumber: 7,
    companyId: 'co-1',
    fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
    deliveryMode: OrderLogisticsMode.DRIVER,
    deliveryScheduledAt: null,
    promisedAt: new Date('2026-10-23T13:00:00Z'),
    customer: { fullName: 'Sardor Rahimov', telegramChatId: '555' },
    totalAmount: '150000.00',
    paidAmount: '50000.00',
    waivedAmount: '0.00',
    items: [
      { itemStatus: OrderLifecycleStatus.PACKAGED },
      { itemStatus: OrderLifecycleStatus.PACKAGED },
      // Chiqib ketgan buyum sanalmaydi.
      { itemStatus: OrderLifecycleStatus.CANCELLED },
    ],
    ...overrides,
  } as unknown as Order;
}

function event(
  activityType: OrderActivityType,
  extra: Partial<OrderActivityEvent> = {},
): OrderActivityEvent {
  return {
    companyId: 'co-1',
    orderId: 'order-1',
    activityType,
    performedById: 'packager-1',
    metadata: null,
    ...extra,
  };
}

const recipients = {
  operatorsAndAdmins: async () => ['operator-1'],
  logisticsOffice: async () => ['operator-1'],
  financeStaffAndAdmins: async () => ['cashier-1'],
  cashReceivers: async () => ['cashier-1'],
  intakeReceivers: async () => ['intake-1'],
  byRole: async () => ['washer-1'],
  forWorkshop: async () => ['washer-1'],
  forPendingWork: async () => null,
  actorById: async () => ({ name: 'Aziz', role: UserRole.PACKAGER }),
} as never;

const router = new NotificationRouterService(
  recipients,
  { findOne: async () => ({ id: 'co-1', name: 'Toza Gilam' }) } as never,
  { valueOf: async () => 0 } as never,
  { count: async () => 0 } as never,
);

const customerMessages = (r: Awaited<ReturnType<typeof router.resolve>>) =>
  r.outbound.filter((m) => m.meta?.audience === 'customer');

describe('Mijozga «buyurtma tayyor»', () => {
  const ready = event(OrderActivityType.ORDER_STATUS_CHANGED, {
    fromStatus: OrderLifecycleStatus.PACKAGING,
    toStatus: OrderLifecycleStatus.PACKAGED,
  });

  it('oxirgi buyum qadoqlanganda mijozga xabar ketadi', async () => {
    const r = await router.resolve(ready, order());
    const [msg] = customerMessages(r);
    expect(msg).toBeDefined();
    expect(msg.channel).toBe(NotificationChannel.TELEGRAM);
    expect(msg.topic).toBe('customer_ready');
    expect(msg.text).toContain('№\u00a07 buyurtmangiz tayyor');
    // Tirik buyumlar soni va to'lanadigan qoldiq (150 000 − 50 000).
    expect(msg.text).toContain('Buyumlar soni: <b>2 ta</b>');
    expect(msg.text).toContain('100 000');
    // Vaqt kelishilmagan — keyingi qadam aytiladi.
    expect(msg.text).toContain('bog‘lanamiz');
    expect(String(msg.meta?.textRu)).toContain('Заказ №\u00a07 готов');
  });

  it('o‘zi olib ketadigan mijozga «olib ketishingiz mumkin»', async () => {
    const r = await router.resolve(
      ready,
      order({ deliveryMode: OrderLogisticsMode.CUSTOMER }),
    );
    const [msg] = customerMessages(r);
    expect(msg.text).toContain('olib ketishingiz mumkin');
    expect(msg.text).not.toContain('bog‘lanamiz');
  });

  it('operatorga ham bitta «Buyurtma tayyor»', async () => {
    const r = await router.resolve(ready, order());
    expect(r.inApp.filter((n) => n.type === 'order_packaged')).toHaveLength(1);
  });

  it('mijoz o‘zi olib ketsa operatorga «yetkazishni rejalashtiring» demaydi', async () => {
    const r = await router.resolve(
      ready,
      order({ deliveryMode: OrderLogisticsMode.CUSTOMER }),
    );
    const [n] = r.inApp.filter((x) => x.type === 'order_packaged');
    expect(n.data?.msg).toBe('order_packaged_collect');
    expect(n.body).not.toContain('rejalashtiring');
  });

  it('qabul tugmasi bosilguncha yuvuvchiga «navbatga tushdi» ketmaydi', async () => {
    const added = (inQueue: boolean) =>
      router.resolve(
        event(OrderActivityType.ORDER_ITEMS_ADDED, {
          metadata: { itemCount: 1, inQueue },
        }),
        order(),
      );
    const sent = async (inQueue: boolean) =>
      (await added(inQueue)).inApp.filter((x) => x.type === 'order_items_added');
    expect(await sent(false)).toHaveLength(0);
    expect(await sent(true)).toHaveLength(1);
  });

  it('buyum hodisasi «tayyor» xabarini YUBORMAYDI (takror bo‘lmasin)', async () => {
    const r = await router.resolve(
      event(OrderActivityType.ITEM_STATUS_CHANGED, {
        fromStatus: OrderLifecycleStatus.PACKAGING,
        toStatus: OrderLifecycleStatus.PACKAGED,
      }),
      order(),
    );
    expect(customerMessages(r)).toHaveLength(0);
    expect(r.inApp.filter((n) => n.type === 'order_packaged')).toHaveLength(0);
  });

  it('yetkazishdan qaytib qayta qadoqlangan buyurtma qayta «tayyor» demaydi', async () => {
    const r = await router.resolve(
      event(OrderActivityType.ORDER_STATUS_CHANGED, {
        fromStatus: OrderLifecycleStatus.PENDING_INTAKE,
        toStatus: OrderLifecycleStatus.PACKAGED,
      }),
      order(),
    );
    expect(customerMessages(r)).toHaveLength(0);
  });

  it('Telegram bo‘lmasa SMS — Eskiz shabloni bilan, ortiqcha nuqtasiz', async () => {
    const r = await router.resolve(
      ready,
      order({
        customer: { fullName: 'Ali', phoneNumber: '+998901112233' },
      } as Partial<Order>),
    );
    // Telegram nusxasi `to` bo'sh — faqat oila a'zolariga (`deliver`).
    const tg = r.outbound.find((o) => o.channel === NotificationChannel.TELEGRAM);
    expect(tg?.to).toBe('');
    const msg = r.outbound.find((o) => o.channel === NotificationChannel.SMS)!;
    expect(msg.channel).toBe(NotificationChannel.SMS);
    expect(msg.text).toBe(
      "Toza Gilam: #7 buyurtmangiz tayyor. Yetkazish vaqtini kelishish uchun siz bilan bog'lanamiz.",
    );
    expect(msg.meta?.smsKind).toBe('ready');
    expect(msg.text).not.toMatch(/\.\./);
  });
});

describe('Sexga qabul — mijozga xabar YO‘Q', () => {
  // Gilamni mijoz o'zi bergan — «sexga qabul qilindi» unga yangilik emas,
  // «kelmadi» nomuvofiqligi esa rahbar hal qilmasdan unga yetib borardi.
  it('PICKUP_ITEMS_RECORDED mijozga yuborilmaydi', async () => {
    const r = await router.resolve(
      event(OrderActivityType.PICKUP_ITEMS_RECORDED, {
        metadata: { itemCount: 3 },
      }),
      order(),
    );
    expect(customerMessages(r)).toHaveLength(0);
  });
});

describe('«Tayyor» mijozga BIR marta', () => {
  it('qayta yuvishdan keyin qayta qadoqlansa mijozga ketmaydi, operatorga ketadi', async () => {
    const seenBefore = new NotificationRouterService(
      recipients,
      { findOne: async () => ({ id: 'co-1', name: 'Toza Gilam' }) } as never,
      { valueOf: async () => 0 } as never,
      { count: async () => 1 } as never,
    );
    const r = await seenBefore.resolve(
      event(OrderActivityType.ORDER_STATUS_CHANGED, {
        fromStatus: OrderLifecycleStatus.PACKAGING,
        toStatus: OrderLifecycleStatus.PACKAGED,
      }),
      order(),
    );
    expect(customerMessages(r)).toHaveLength(0);
    expect(r.inApp.filter((n) => n.type === 'order_packaged')).toHaveLength(1);
  });
});

describe('Mijozga «yo‘lga chiqdi» — kim va uning raqami', () => {
  const withPhone = new NotificationRouterService(
    {
      ...(recipients as object),
      actorById: async () => ({
        name: 'Bekzod Ergashev',
        role: UserRole.DRIVER,
        phone: '+998901234567',
      }),
    } as never,
    { findOne: async () => ({ id: 'co-1', name: 'Toza Gilam' }) } as never,
    { valueOf: async () => 0 } as never,
    { count: async () => 0 } as never,
  );

  it('olib ketishda haydovchi ismi va telefoni', async () => {
    const r = await withPhone.resolve(
      event(OrderActivityType.EN_ROUTE_CONFIRMED, { performedById: 'driver-1' }),
      order(),
    );
    const [msg] = customerMessages(r);
    expect(msg.text).toContain('Haydovchi: <b>Bekzod Ergashev</b>');
    expect(msg.text).toContain('Telefon: <b>+998901234567</b>');
    expect(String(msg.meta?.textRu)).toContain('Телефон');
  });

  it('yetkazishda ham — raqam va to‘lanadigan summa', async () => {
    const r = await withPhone.resolve(
      event(OrderActivityType.DELIVERY_STARTED, { performedById: 'driver-1' }),
      order(),
    );
    const [msg] = customerMessages(r);
    expect(msg.text).toContain('+998901234567');
    expect(msg.text).toContain('To‘lanadi');
  });

  it('ETA bo‘lsa kartaga qo‘shiladi', async () => {
    const withEta = new NotificationRouterService(
      {
        ...(recipients as object),
        actorById: async () => ({
          name: 'Bekzod Ergashev',
          role: UserRole.DRIVER,
          phone: '+998901234567',
        }),
      } as never,
      { findOne: async () => ({ id: 'co-1', name: 'Toza Gilam' }) } as never,
      { valueOf: async () => 0 } as never,
      { count: async () => 0 } as never,
      {
        forOrder: async () => ({ km: 3.9, minutes: 7, approx: false }),
      } as never,
    );
    const r = await withEta.resolve(
      event(OrderActivityType.DELIVERY_STARTED, { performedById: 'driver-1' }),
      order({
        customer: {
          fullName: 'Sardor Rahimov',
          telegramChatId: '555',
          locationLat: '41.3',
          locationLng: '69.2',
        },
      } as Partial<Order>),
    );
    const [msg] = customerMessages(r);
    expect(msg.text).toContain('Taxminan qoldi');
    expect(msg.text).toContain('3,9 km');
    expect(msg.text).toContain('7 daqiqa');
    expect(String(msg.meta?.textRu)).toContain('Примерно осталось');
  });
});

describe('Mijozga «yetkazish vaqti belgilandi»', () => {
  it('vaqt va to‘lanadigan summa bilan', async () => {
    const r = await router.resolve(
      event(OrderActivityType.DELIVERY_DRIVER_ASSIGNED, {
        metadata: { isInitialSchedule: true },
      }),
      order({
        deliveryDriverId: 'driver-1',
        deliveryScheduledAt: new Date('2026-10-25T09:00:00Z'),
      } as Partial<Order>),
    );
    const [msg] = customerMessages(r);
    expect(msg.text).toContain('yetkazish vaqti belgilandi');
    expect(msg.text).toContain('Vaqt:');
    expect(msg.text).toContain('To‘lanadi');
  });

  it('vaqtsiz rejalashtirishda xabar yo‘q — bu «tayyor» ning takrori bo‘lardi', async () => {
    const r = await router.resolve(
      event(OrderActivityType.DELIVERY_DRIVER_ASSIGNED, {
        metadata: { isInitialSchedule: true },
      }),
      order({ deliveryDriverId: 'driver-1' } as Partial<Order>),
    );
    expect(customerMessages(r)).toHaveLength(0);
  });
});

describe('Mijozga «yakunlandi» — qarz bilan', () => {
  it('jami, to‘langan, qarz va to‘lash MUDDATI aytiladi', async () => {
    const due = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const r = await new NotificationRouterService(
      {
        operatorsFinanceAndAdmins: async () => [],
        actorById: async () => ({ name: 'A', role: UserRole.DRIVER }),
      } as never,
      { findOne: async () => ({ id: 'co-1', name: 'Toza Gilam' }) } as never,
      { valueOf: async () => 0 } as never,
      { count: async () => 0 } as never,
    ).resolve(
      event(OrderActivityType.ORDER_CLOSED, {
        metadata: {
          totalAmount: '280000.00',
          paidAmount: '20000.00',
          waivedAmount: '0.00',
          debt: '260000.00',
          debtDueAt: due,
        },
      }),
      order({ customerRating: 5 } as Partial<Order>),
    );
    const [msg] = customerMessages(r);
    expect(msg.text).toContain('qarz qoldi');
    expect(msg.text).toContain('Jami: <b>280 000');
    expect(msg.text).toContain('To‘landi: <b>20 000');
    expect(msg.text).toContain('Qarz: <b>260 000');
    expect(msg.text).toContain('To‘lash muddati');
    expect(msg.text).toContain('istalgan paytda shu botda');
    expect(String(msg.meta?.textRu)).toContain('Срок оплаты');
  });
});

describe('Mijozga «yakunlandi» — kechish «Jami» dan ayiriladi', () => {
  // Mijozga kechish alohida «Kechildi/Списано» qatori emas: Jami − To'landi
  // = Qarz doim mos kelsin. Kutilayotgan (rahbar tasdig'idagi) kechish
  // `waivedAmount` da yo'q, lekin qarz uni ayirgan — farqdan topiladi.
  const closed = (meta: Record<string, string>) =>
    new NotificationRouterService(
      {
        operatorsFinanceAndAdmins: async () => [],
        actorById: async () => ({ name: 'A', role: UserRole.DRIVER }),
      } as never,
      { findOne: async () => ({ id: 'co-1', name: 'Toza Gilam' }) } as never,
      { valueOf: async () => 0 } as never,
      { count: async () => 0 } as never,
    ).resolve(
      event(OrderActivityType.ORDER_CLOSED, { metadata: meta }),
      order({ customerRating: 5 } as Partial<Order>),
    );

  it('tasdiqlangan kechish', async () => {
    const r = await closed({
      totalAmount: '180000.00',
      paidAmount: '30000.00',
      waivedAmount: '10000.00',
      debt: '140000.00',
    });
    const [msg] = customerMessages(r);
    expect(msg.text).toContain('Jami: <b>170 000');
    expect(msg.text).toContain('Qarz: <b>140 000');
    expect(msg.text).not.toMatch(/Kechildi|Kechish/);
    expect(String(msg.meta?.textRu)).not.toContain('Списано');
  });

  it('rahbar tasdig‘idagi kechish ham', async () => {
    const r = await closed({
      totalAmount: '288000.00',
      paidAmount: '20000.00',
      waivedAmount: '0.00',
      debt: '260000.00',
    });
    const [msg] = customerMessages(r);
    expect(msg.text).toContain('Jami: <b>280 000');
    expect(msg.text).toContain('Qarz: <b>260 000');
  });
});

describe('Qarz eslatmasi — muddat qo‘yilgan kuni yuborilmaydi', () => {
  it('soatga qaraydi va o‘sha kuni qo‘yilgan muddatni chetlaydi', () => {
    const src = readFileSync(
      resolve(__dirname, 'notification-scheduler.service.ts'),
      'utf8',
    );
    const fn = src.slice(
      src.indexOf('private async debtDueReminders('),
      src.indexOf('private async debtDueSetToday('),
    );
    // «1 kun oldin» ham sozlangan soatda (ilgari yopilishdan 5 daqiqa keyin).
    expect(fn).toMatch(/dateStr === noticeStr && nowHour >= reminderHour/);
    expect((fn.match(/debtDueSetToday\(/g) ?? []).length).toBe(2);
  });
});

/**
 * Ilgari `ORDER_CANCELLED`, bajarilmagan tashrif va pul qaytarish
 * mijozga UMUMAN bormasdi; bekor qilingan buyurtmaga yo'lga chiqqan
 * haydovchi ham bilmasdi.
 */
describe('Mijozga bekor qilish, bajarilmagan tashrif, pul qaytarish', () => {
  it('bekor qilindi — mijozga va qo‘lida ishi bor haydovchiga', async () => {
    const r = await router.resolve(
      event(OrderActivityType.ORDER_CANCELLED, {
        performedById: 'operator-1',
        metadata: { category: 'customer_refused', fromStatus: OrderLifecycleStatus.IN_TRANSIT },
      }),
      order({ status: OrderLifecycleStatus.CANCELLED, driverId: 'driver-1' } as Partial<Order>),
    );
    const c = customerMessages(r);
    expect(c).toHaveLength(1);
    expect(c[0].text).toContain('buyurtmangiz bekor qilindi');
    expect(String(c[0].meta?.textRu)).toContain('отменён');
    expect(r.inApp.map((x) => x.recipientId)).toContain('driver-1');
  });

  it('xato kiritilgan buyurtma — mijozga xabar yo‘q', async () => {
    const r = await router.resolve(
      event(OrderActivityType.ORDER_CANCELLED, {
        metadata: { category: 'entry_error', fromStatus: OrderLifecycleStatus.PENDING },
      }),
      order({ status: OrderLifecycleStatus.CANCELLED } as Partial<Order>),
    );
    expect(customerMessages(r)).toHaveLength(0);
  });

  it('haydovchi mijozni topa olmadi — mijozga keyingi qadam', async () => {
    const r = await router.resolve(
      event(OrderActivityType.PICKUP_DRIVER_ASSIGNED, {
        performedById: 'driver-1',
        metadata: { released: true, visitFailed: true, previousDriverId: 'driver-1' },
      }),
      order({ status: OrderLifecycleStatus.PENDING } as Partial<Order>),
    );
    const c = customerMessages(r);
    expect(c).toHaveLength(1);
    expect(c[0].text).toContain('topa olmadi');
    expect(c[0].text).toContain('bog‘lanamiz');
  });

  it('pul qaytarildi — summa bilan', async () => {
    const r = await router.resolve(
      event(OrderActivityType.PAYMENT_REFUNDED, { metadata: { amount: '50000.00' } }),
      order(),
    );
    const c = customerMessages(r);
    expect(c).toHaveLength(1);
    expect(c[0].text).toContain('qaytarildi');
    expect(c[0].text).toContain('50 000');
  });
});

describe('Mijozga to‘lov tasdig‘i, haydovchiga usul o‘zgargani', () => {
  it('Click orqali to‘lov — mijozga tasdiq', async () => {
    const r = await router.resolve(
      event(OrderActivityType.PAYMENT_RECEIVED, {
        performedById: null,
        metadata: { amount: '80000.00', paymentMethod: 'click', onlineClick: true },
      }),
      order(),
    );
    const c = customerMessages(r);
    expect(c).toHaveLength(1);
    expect(c[0].text).toContain('to‘lov qabul qilindi');
    expect(c[0].text).toContain('80 000');
  });

  it('naqd to‘lov (yopilishda) — mijozga alohida xabar YO‘Q, yopilish xabari yetadi', async () => {
    const r = await router.resolve(
      event(OrderActivityType.PAYMENT_RECEIVED, { metadata: { amount: '80000.00', paymentMethod: 'cash' } }),
      order(),
    );
    expect(customerMessages(r)).toHaveLength(0);
  });

  describe('xodim olgan avans — summani mijozning o‘zi ko‘radi', () => {
    const advance = (metadata: Record<string, unknown>) =>
      router.resolve(
        event(OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER, {
          performedById: 'driver-1',
          metadata: {
            amount: '100000.00',
            paymentMethod: 'cash',
            advance: true,
            ...metadata,
          },
        }),
        order(),
      );
    const sms = (r: Awaited<ReturnType<typeof advance>>) =>
      r.outbound.filter((o) => o.channel === NotificationChannel.SMS);

    it('olindi: summa, usul, kim olgani va «farq qilsa ayting»', async () => {
      const r = await advance({});
      const c = customerMessages(r);
      expect(c).toHaveLength(1);
      expect(c[0].text).toContain('oldindan to‘lov qabul qilindi');
      expect(c[0].text).toContain('100 000');
      expect(c[0].text).toContain('Naqd');
      expect(c[0].text).toContain('Aziz');
      expect(c[0].text).toContain('bizga ayting');
      // Kassirga avvalgidek xabar boradi.
      expect(r.inApp.map((x) => x.recipientId)).toEqual(['cashier-1']);
    });

    it('aralash avansda har usul alohida', async () => {
      const r = await advance({
        tender: [
          { method: 'cash', amount: '60000.00' },
          { method: 'click', amount: '40000.00' },
        ],
      });
      const { text } = customerMessages(r)[0];
      expect(text).toContain('60 000');
      expect(text).toContain('40 000');
    });

    it('keyin kamaytirilsa — yangi va avvalgi summa', async () => {
      const r = await advance({ amount: '50000.00', oldAmount: '100000.00', edited: true });
      const { text } = customerMessages(r)[0];
      expect(text).toContain('o‘zgartirildi');
      expect(text).toContain('50 000');
      expect(text).toContain('100 000');
    });

    it('faqat usul o‘zgarsa — mijozga xabar yo‘q', async () => {
      const r = await advance({ oldAmount: '100000.00', edited: true });
      expect(customerMessages(r)).toHaveLength(0);
    });

    it('bekor qilinsa — «pulingiz qaytarilmagan bo‘lsa»', async () => {
      const r = await advance({ cancelled: true });
      const { text } = customerMessages(r)[0];
      expect(text).toContain('bekor qilindi');
      expect(text).toContain('qaytarilmagan bo‘lsa');
    });

    it('SMS faqat tayyor shablon bilan', async () => {
      const phone = { customer: { fullName: 'S', phoneNumber: '+998901112233' } };
      const send = (metadata: Record<string, unknown>) =>
        router.resolve(
          event(OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER, {
            metadata: { amount: '100000.00', advance: true, ...metadata },
          }),
          order(phone as Partial<Order>),
        );
      expect(sms(await send({}))[0]).toMatchObject({
        text: expect.stringContaining("oldindan to'lov qabul qilindi"),
        meta: { smsKind: 'paid' },
      });
      expect(sms(await send({ cancelled: true }))[0]).toMatchObject({
        meta: { smsKind: 'refund' },
      });
    });

    it('yakuniy to‘lov va Click havolasi — bu yerdan xabar yo‘q', async () => {
      expect(customerMessages(await advance({ advance: false }))).toHaveLength(0);
      expect(customerMessages(await advance({ onlineClick: true }))).toHaveLength(0);
    });
  });

  it('qarz to‘lovi — mijozga tasdiq', async () => {
    const r = await router.resolve(
      event(OrderActivityType.DEBT_REPAID, { metadata: { amount: '30000.00', paymentMethod: 'cash' } }),
      order(),
    );
    const c = customerMessages(r);
    expect(c).toHaveLength(1);
    expect(c[0].text).toContain('qarz to‘lovi qabul qilindi');
  });

  it('olib kelish «mijozning o‘zi» ga o‘tdi — avvalgi haydovchiga xabar', async () => {
    const r = await router.resolve(
      event(OrderActivityType.LOGISTICS_MODE_CHANGED, {
        performedById: 'operator-1',
        metadata: { pickupMode: { from: 'driver', to: 'customer' }, previousDriverId: 'driver-1' },
      }),
      order(),
    );
    expect(r.inApp.map((x) => x.recipientId)).toContain('driver-1');
  });
});

describe('Jamoadan chiqarilgan xodimga xabar', () => {
  it('yuvuvchi chiqarildi — o‘ziga', async () => {
    const r = await router.resolve(
      event(OrderActivityType.WASHER_REMOVED, {
        performedById: 'lead-1',
        shortId: 'A12',
        metadata: { workerId: 'washer-2', wasPending: false },
      } as Partial<OrderActivityEvent>),
      order(),
    );
    const m = r.inApp.find((x) => x.recipientId === 'washer-2');
    expect(m?.title).toContain('yuvishdan chiqarildingiz');
  });

  it('o‘zi chiqsa — xabar yo‘q', async () => {
    const r = await router.resolve(
      event(OrderActivityType.PACKAGER_REMOVED, {
        performedById: 'packager-2',
        metadata: { selfCancel: true },
      }),
      order(),
    );
    expect(r.inApp).toHaveLength(0);
  });
});

describe('Sexga topshirish bekor qilindi', () => {
  it('qabul qiluvchilarga xabar — eski «buyurtma keldi» qolib ketmasin', async () => {
    const r = await router.resolve(
      event(OrderActivityType.PICKUP_HANDOVER_UNDONE, { performedById: 'driver-1', metadata: { itemCount: 2 } }),
      order(),
    );
    const m = r.inApp.find((x) => x.recipientId === 'intake-1');
    expect(m?.title).toContain('topshirish bekor qilindi');
  });
});
