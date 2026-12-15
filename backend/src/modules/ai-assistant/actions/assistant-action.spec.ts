import { parseMoneyRequest } from './money-action-rules';
import { JwtService } from '@nestjs/jwt';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  UserRole,
} from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import type { AssistantToolResult } from '../tools/assistant-tool.types';
import { AssistantActionService } from './assistant-action.service';
import {
  ACTION_QUESTION,
  actionsForRole,
  parseNoteRequest,
  parseReminderRequest,
  parseStaffMessage,
  resolveCallTime,
  resolveReminderTime,
} from './assistant-actions';

const ORDER_ID = '11111111-1111-1111-1111-111111111111';
const CUSTOMER_ID = '22222222-2222-2222-2222-222222222222';
const STRANGER_ID = '33333333-3333-3333-3333-333333333333';

describe('AI yordamchi amallari', () => {
  const llm = { generateJson: jest.fn() };
  const permissions = { can: jest.fn() };
  const orders = {
    setUrgent: jest.fn(),
    updateOrderByAdmin: jest.fn(),
    create: jest.fn(),
    cancelOrder: jest.fn(),
  };
  const intake = { assignDriver: jest.fn() };
  const followUps = { scheduleSalesCall: jest.fn() };
  const watches = {
    create: jest.fn().mockResolvedValue({ id: 'w-new', dueAt: new Date() }),
    listOpen: jest.fn().mockResolvedValue([]),
    cancel: jest.fn().mockResolvedValue(0),
  };
  const reminders = {
    create: jest.fn().mockResolvedValue({ id: 'r-new', dueAt: new Date() }),
    listOpen: jest.fn().mockResolvedValue([]),
    cancel: jest.fn().mockResolvedValue(0),
  };
  const notifications = { deliver: jest.fn() };
  const metricWatches = {
    currentValue: jest.fn().mockResolvedValue(640000),
    create: jest.fn().mockResolvedValue({
      startsOn: '2026-11-14',
      endsOn: '2026-11-14',
      checkMinute: 1200,
    }),
    listOpen: jest.fn().mockResolvedValue([]),
    stop: jest.fn().mockResolvedValue(1),
  };
  const STAFF_ID = '44444444-4444-4444-4444-444444444444';
  const userQb = {
    select: () => userQb,
    where: () => userQb,
    andWhere: () => userQb,
    orderBy: () => userQb,
    take: () => userQb,
    getMany: jest
      .fn()
      .mockResolvedValue([
        { id: STAFF_ID, fullName: 'Umid Qodirov', role: UserRole.WASHER },
      ]),
  };
  const userRepo = {
    createQueryBuilder: () => userQb,
    findOne: jest.fn(),
  };
  const order = {
    id: ORDER_ID,
    orderNumber: 452,
    status: OrderLifecycleStatus.WASHING,
    fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
    isUrgent: false,
    driverId: null as string | null,
  };
  const qb = {
    select: () => qb,
    where: () => qb,
    andWhere: () => qb,
    getMany: jest.fn(),
  };
  const orderRepo = { createQueryBuilder: () => qb, findOne: jest.fn() };
  const config = { get: () => 'test-secret-which-is-long-enough-123' };
  const alerts = {
    countOpen: jest.fn().mockResolvedValue(0),
    assertCanAdd: jest.fn(),
  };
  // Pul amallari — o'z spec'ida; bu yerda haqiqiy tahlil va soxta taklif.
  const money = {
    parse: (m: string) => parseMoneyRequest(m),
    propose: jest
      .fn()
      .mockResolvedValue({ proposals: [], rejected: ['money'] }),
    confirm: jest.fn(),
  };
  // Buyurtma ochish taklifi uchun — mijozlar va xizmatlar ro'yxati.
  const CUSTOMER_ID_2 = '55555555-5555-5555-5555-555555555555';
  const SERVICE_ID = '66666666-6666-6666-6666-666666666666';
  const customers = {
    findAll: jest.fn().mockResolvedValue({
      data: [
        { id: CUSTOMER_ID, fullName: 'Sardor Rahimov' },
        { id: CUSTOMER_ID_2, fullName: 'Ali Driver' },
      ],
      meta: { total: 2 },
    }),
  };
  const services = {
    catalog: jest.fn().mockResolvedValue([
      { id: SERVICE_ID, name: 'Gilam yuvish', isActive: true },
    ]),
  };
  const actionUses = {
    insert: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const service = new AssistantActionService(
    config as never,
    new JwtService({}),
    llm as never,
    permissions as never,
    orders as never,
    intake as never,
    followUps as never,
    watches as never,
    reminders as never,
    metricWatches as never,
    alerts as never,
    notifications as never,
    money as never,
    customers as never,
    services as never,
    orderRepo as never,
    userRepo as never,
    actionUses as never,
  );

  const admin: AuthUser = {
    sub: 'u1',
    userId: 'u1',
    role: UserRole.COMPANY_ADMIN,
    companyId: 'c1',
    fullName: 'Admin',
  };
  const lapsedResult = {
    name: 'lapsed_customers' as const,
    ok: true,
    summary: '',
    links: [
      {
        href: `/customers/${CUSTOMER_ID}`,
        label: 'Sardor Rahimov',
        kind: 'customer' as const,
      },
    ],
  };
  const outcome = (
    message: string,
    toolResults: AssistantToolResult[] = [lapsedResult],
    user = admin,
  ) =>
    service.propose({
      message,
      user,
      llm: {
        provider: 'gemini',
        apiKey: 'k',
        model: 'm',
        embed: null,
        speech: null,
        tts: null,
        keySource: 'platform',
      },
      history: [],
      toolResults,
    });
  const propose = async (
    message: string,
    toolResults: AssistantToolResult[] = [lapsedResult],
    user = admin,
  ) => (await outcome(message, toolResults, user)).proposals;
  const respond = (actions: unknown[]) =>
    llm.generateJson.mockResolvedValue({
      data: { actions },
      model: 'm',
      tried: ['m'],
    });

  beforeEach(() => {
    jest.clearAllMocks();
    permissions.can.mockResolvedValue(true);
    qb.getMany.mockResolvedValue([{ id: ORDER_ID, orderNumber: 452 }]);
    orderRepo.findOne.mockResolvedValue(order);
  });

  it('amal so‘ralgan savolni taniydi, oddiy savolni emas', () => {
    expect(ACTION_QUESTION.test('#452 ni shoshilinch qil')).toBe(true);
    // Foydalanuvchining haqiqiy iborasi — ilgari tanilmas edi.
    expect(ACTION_QUESTION.test('buyurtmani shoshilinchga utkaz')).toBe(true);
    expect(ACTION_QUESTION.test('#3 ni shoshilinchga o‘tkaz')).toBe(true);
    expect(ACTION_QUESTION.test('shoshilinch qilib qo‘y')).toBe(true);
    expect(ACTION_QUESTION.test('ularga qo‘ng‘iroq rejalashtir')).toBe(true);
    expect(ACTION_QUESTION.test('#452 ga haydovchini biriktir')).toBe(true);
    expect(ACTION_QUESTION.test('shoshilinch buyurtma nima degani?')).toBe(
      false,
    );
    expect(ACTION_QUESTION.test('qancha qarz bor')).toBe(false);
    expect(ACTION_QUESTION.test('#452 izohiga yoz: 18:00 dan keyin')).toBe(
      true,
    );
    expect(ACTION_QUESTION.test('menga soat 15:00 da eslat')).toBe(true);
    expect(ACTION_QUESTION.test('Umidga xabar yubor: gilamni tez yuvsin')).toBe(
      true,
    );
    // Bekor qilish — buyurtma raqami bilan (how-to savol raqamsiz, mos emas).
    expect(ACTION_QUESTION.test('#452 ni bekor qil')).toBe(true);
    expect(ACTION_QUESTION.test('452-buyurtmani bekor qil')).toBe(true);
    expect(ACTION_QUESTION.test('Buyurtmani qanday bekor qilaman?')).toBe(
      false,
    );
    // Buyurtma OCHISH — «buyurtma» va «yarat» orasida so‘z bo‘lsa ham tanilsin
    // (servis message.lowerCase() deb yuboradi, shuning uchun kichik harflar).
    expect(ACTION_QUESTION.test('buyurtma kartasini yarat')).toBe(true);
    expect(ACTION_QUESTION.test('yangi buyurtma och')).toBe(true);
    expect(ACTION_QUESTION.test('buyurtma yaratishni bilib ol')).toBe(false);
  });

  it('buyurtma izohi: eski izoh qoladi, yangi qator oxirida, tahrir yo‘li orqali', async () => {
    respond([
      {
        type: 'add_order_note',
        orderRef: '452',
        note: 'Mijoz 18:00 dan keyin uyda',
      },
    ]);
    const [p] = await propose(
      '#452 izohiga yoz: mijoz 18:00 dan keyin uyda',
      [],
    );
    expect(p).toMatchObject({
      type: 'add_order_note',
      params: { orderNumber: 452, note: 'Mijoz 18:00 dan keyin uyda' },
    });
    orderRepo.findOne.mockResolvedValueOnce({
      id: ORDER_ID,
      notes: 'Eski izoh',
    });
    expect(await service.confirm(p.token, admin)).toEqual({
      ok: true,
      type: 'add_order_note',
      orderNumber: 452,
    });
    expect(orders.updateOrderByAdmin).toHaveBeenCalledWith(
      ORDER_ID,
      { notes: 'Eski izoh\nMijoz 18:00 dan keyin uyda' },
      admin,
    );
  });

  it('buyurtma ochish: mijoz va xizmat ro‘yxatdan, dona soni bilan karta', async () => {
    respond([
      {
        type: 'create_order_draft',
        customerId: CUSTOMER_ID,
        serviceId: SERVICE_ID,
        quantity: 2,
      },
    ]);
    const [p] = await propose('Sardorga buyurtma och: gilam yuvish, 2 dona', []);
    expect(p).toMatchObject({
      type: 'create_order_draft',
      params: {
        customerId: CUSTOMER_ID,
        customerName: 'Sardor Rahimov',
        serviceId: SERVICE_ID,
        serviceName: 'Gilam yuvish',
        quantity: 2,
      },
    });
    // Bir martalik belgi — jti token bilan keladi.
    expect(typeof p.params.jti).toBe('string');
    expect(p.params.jti.length).toBeGreaterThan(10);
  });

  it('buyurtma ochish: tasdiqda OrdersService.create chaqiriladi, ikkinchi urinish rad etiladi', async () => {
    orders.create.mockResolvedValue({ id: 'new-order', orderNumber: 453 });
    respond([
      {
        type: 'create_order_draft',
        customerId: CUSTOMER_ID,
        serviceId: SERVICE_ID,
      },
    ]);
    const [p] = await propose('Sardorga buyurtma och', []);
    const r = await service.confirm(p.token, admin);
    expect(r).toEqual({
      ok: true,
      type: 'create_order_draft',
      orderNumber: 453,
      customerName: 'Sardor Rahimov',
    });
    expect(orders.create).toHaveBeenCalledWith(
      {
        customerId: CUSTOMER_ID,
        items: [{ serviceId: SERVICE_ID, quantity: 1 }],
      },
      admin,
    );
    // Ikkinchi bosish — PK ga uriladi (bir martalik).
    actionUses.insert.mockRejectedValueOnce(new Error('duplicate key'));
    await expect(service.confirm(p.token, admin)).rejects.toThrow(
      'Bu karta allaqachon bajarilgan',
    );
  });

  it('buyurtma ochish: mijoz ro‘yxatda yo‘q bo‘lsa sababi aytiladi', async () => {
    respond([
      {
        type: 'create_order_draft',
        customerId: '99999999-9999-9999-9999-999999999999',
        serviceId: SERVICE_ID,
      },
    ]);
    const r = await outcome('Kimdirga buyurtma och', []);
    expect(r.proposals).toHaveLength(0);
    expect(r.rejected[0]).toContain('Kimga buyurtma ochilishini');
  });

  it('buyurtma ochish: dona soni chegaralanadi (0→1, 150→99, noto‘g‘ri→1)', async () => {
    // 0 yoki manfiy — 1 ga ko'tariladi (kamida 1 dona).
    respond([
      { type: 'create_order_draft', customerId: CUSTOMER_ID, serviceId: SERVICE_ID, quantity: 0 },
    ]);
    let [p] = await propose('Sardorga buyurtma och', []);
    expect(p.params.quantity).toBe(1);

    // 99 dan katta — 99 ga cheklanadi.
    respond([
      { type: 'create_order_draft', customerId: CUSTOMER_ID, serviceId: SERVICE_ID, quantity: 150 },
    ]);
    [p] = await propose('Sardorga buyurtma och', []);
    expect(p.params.quantity).toBe(99);

    // Noto'g'ri qiymat (matn) — 1 ga tushadi.
    respond([
      { type: 'create_order_draft', customerId: CUSTOMER_ID, serviceId: SERVICE_ID, quantity: 'abc' },
    ]);
    [p] = await propose('Sardorga buyurtma och', []);
    expect(p.params.quantity).toBe(1);
  });

  it('buyurtma ochish: xizmat ro‘yxatda yo‘q bo‘lsa sababi aytiladi', async () => {
    respond([
      {
        type: 'create_order_draft',
        customerId: CUSTOMER_ID,
        serviceId: '77777777-7777-7777-7777-777777777777',
      },
    ]);
    const r = await outcome('Sardorga buyurtma och', []);
    expect(r.proposals).toHaveLength(0);
    expect(r.rejected[0]).toContain('Qaysi xizmat ekanini');
  });

  it('buyurtma bekor qilish: orderRef + sabab + category bilan karta', async () => {
    respond([
      {
        type: 'cancel_order',
        orderRef: '452',
        reason: 'Mijoz rad javob berdi',
        category: 'customer_refused',
      },
    ]);
    const [p] = await propose('#452 buyurtmani bekor qil, mijoz rad javob berdi', []);
    expect(p).toMatchObject({
      type: 'cancel_order',
      params: {
        orderId: ORDER_ID,
        orderNumber: 452,
        category: 'customer_refused',
        reason: 'Mijoz rad javob berdi',
      },
    });
    expect(typeof p.params.jti).toBe('string');
  });

  it('buyurtma bekor qilish: tasdiqda cancelOrder chaqiriladi, ikkinchi urinish rad', async () => {
    orders.cancelOrder.mockResolvedValue({ id: ORDER_ID, orderNumber: 452 });
    respond([
      {
        type: 'cancel_order',
        orderRef: '452',
        reason: 'Narx kelishmovchiligi',
        category: 'price',
      },
    ]);
    const [p] = await propose('#452 ni bekor qil', []);
    const r = await service.confirm(p.token, admin);
    expect(r).toEqual({ ok: true, type: 'cancel_order', orderNumber: 452 });
    expect(orders.cancelOrder).toHaveBeenCalledWith(
      ORDER_ID,
      { category: 'price', reason: 'Narx kelishmovchiligi' },
      admin,
    );
    // Ikkinchi bosish — PK ga uriladi (bir martalik).
    actionUses.insert.mockRejectedValueOnce(new Error('duplicate key'));
    await expect(service.confirm(p.token, admin)).rejects.toThrow(
      'Bu karta allaqachon bajarilgan',
    );
  });

  it('buyurtma bekor qilish: yakunlangan buyurtma rad etiladi', async () => {
    orderRepo.findOne.mockResolvedValueOnce({
      id: ORDER_ID,
      orderNumber: 452,
      status: OrderLifecycleStatus.COMPLETED,
    });
    respond([
      { type: 'cancel_order', orderRef: '452', reason: 'X' },
    ]);
    const r = await outcome('#452 ni bekor qil', []);
    expect(r.proposals).toHaveLength(0);
    expect(r.rejected[0]).toContain('yopilgan yoki bekor qilingan');
  });

  it('eslatma: vaqt aytilmasa karta yo‘q va sababi aytiladi; tasdiqda yoziladi', async () => {
    respond([{ type: 'remind_me', note: 'Sardorga qo‘ng‘iroq' }]);
    const r = await outcome('menga Sardorga qo‘ng‘iroqni eslat', []);
    expect(r.proposals).toHaveLength(0);
    expect(r.rejected[0]).toContain('vaqti aniq emas');

    respond([{ type: 'remind_me', note: 'Sardorga qo‘ng‘iroq', minutes: 30 }]);
    const [p] = await propose(
      '30 daqiqadan keyin Sardorga qo‘ng‘iroqni eslat',
      [],
    );
    expect(p.type).toBe('remind_me');
    await service.confirm(p.token, admin);
    expect(reminders.create).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Sardorga qo‘ng‘iroq', orderId: null }),
      admin,
    );
  });

  it('eslatma: model vaqtni buzsa (minutes: 0) — xodim so‘zidagi soat olinadi', async () => {
    respond([{ type: 'remind_me', note: 'Kassani yopish', minutes: 0 }]);
    const [p] = await propose('Soat 18:00 da menga kassani yopishni eslat', []);
    expect(p?.type).toBe('remind_me');
    const due = new Date(p.type === 'remind_me' ? p.params.dueAt : '');
    // 18:00 Toshkent = 13:00 UTC.
    expect(due.getUTCHours()).toBe(13);
    expect(due.getUTCMinutes()).toBe(0);
  });

  it('bir xil eslatma 10 daqiqa ichida ikkinchi marta qo‘yilmaydi', async () => {
    reminders.listOpen.mockResolvedValueOnce([
      {
        id: 'r1',
        text: 'kassani tekshirish',
        dueAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      },
    ]);
    respond([]);
    const r = await outcome(
      '30 daqiqadan keyin kassani tekshirishni eslat',
      [],
    );
    expect(r.proposals).toHaveLength(0);
    expect(r.rejected[0]).toContain('allaqachon qo‘yilgan');
  });

  it('ochiq eslatma/kuzatuv 20 tadan oshsa — yangisi taklif qilinmaydi, sababi aytiladi', async () => {
    alerts.countOpen.mockResolvedValueOnce(20);
    respond([]);
    const r = await outcome(
      '30 daqiqadan keyin kassani tekshirishni eslat',
      [],
    );
    expect(r.proposals).toHaveLength(0);
    expect(r.rejected[0]).toContain('ko‘pi bilan 20');
  });

  it('ichki xabar: oluvchi faqat xodimlar ro‘yxatidan, matn o‘zi; tasdiqda bildirishnoma', async () => {
    respond([{ type: 'message_staff', staffId: STRANGER_ID, note: 'salom' }]);
    const r = await outcome('Umidga xabar yubor: salom', []);
    expect(r.proposals).toHaveLength(0);

    respond([
      {
        type: 'message_staff',
        staffId: STAFF_ID,
        note: 'Gilamni tez yuvsin',
        orderRef: '452',
      },
    ]);
    const [p] = await propose(
      'Umidga xabar yubor: #452 gilamni tez yuvsin',
      [],
    );
    expect(p).toMatchObject({
      type: 'message_staff',
      params: {
        staffId: STAFF_ID,
        text: 'Gilamni tez yuvsin',
        orderNumber: 452,
      },
    });
    userRepo.findOne
      .mockResolvedValueOnce({ id: STAFF_ID, fullName: 'Umid Qodirov' })
      .mockResolvedValueOnce({
        id: 'u1',
        fullName: 'Abbos',
        role: UserRole.COMPANY_ADMIN,
      });
    expect(await service.confirm(p.token, admin)).toEqual({
      ok: true,
      type: 'message_staff',
      staffName: 'Umid Qodirov',
    });
    const [, routed] = notifications.deliver.mock.calls[0];
    expect(routed[0]).toMatchObject({
      recipientId: STAFF_ID,
      type: 'assistant_staff_message',
      data: {
        msg: 'assistant_staff_message',
        text: 'Gilamni tez yuvsin',
        orderNumber: 452,
      },
    });
  });

  it('ko‘rsatkich kuzatuvi: chegara xodim so‘zidan, modelsiz; tasdiqda yoziladi', async () => {
    const r = await outcome(
      'bugungi tushum 1 mln dan kam bo‘lsa xabar ber',
      [],
    );
    expect(llm.generateJson).not.toHaveBeenCalled();
    const [p] = r.proposals;
    expect(p.type).toBe('watch_metric');
    if (p.type !== 'watch_metric') return;
    expect(p.params).toMatchObject({
      metric: 'revenue',
      direction: 'below',
      threshold: 1_000_000,
      checkMinute: 1200,
      daily: false,
      current: 640000,
    });
    await service.confirm(p.token, admin);
    expect(metricWatches.create).toHaveBeenCalledWith(
      expect.objectContaining({ metric: 'revenue', threshold: 1_000_000 }),
      admin,
    );
  });

  it('ko‘rsatkich kuzatuvi: menejerga tushum yo‘q, chegarasiz so‘rov — sababi aytiladi', async () => {
    const manager = { ...admin, role: UserRole.MANAGER };
    const money = await outcome('tushum 1 mln dan kam bo‘lsa ayt', [], manager);
    expect(money.proposals).toEqual([]);
    expect(money.rejected[0]).toContain('faqat rahbarga');
    const [orders] = await propose(
      'har kuni soat 18 da yangi buyurtmalar 20 tadan kam bo‘lsa ayt',
      [],
      manager,
    );
    expect(orders.type === 'watch_metric' && orders.params).toMatchObject({
      metric: 'orders_created',
      threshold: 20,
      checkMinute: 18 * 60,
      daily: true,
    });
    const noNum = await outcome('tushum kam bo‘lsa xabar ber', []);
    expect(noNum.rejected[0]).toContain('Chegara');
    const operator = { ...admin, role: UserRole.OPERATOR };
    const op = await outcome(
      'buyurtmalar 20 tadan kam bo‘lsa ayt',
      [],
      operator,
    );
    expect(op.rejected[0]).toContain('rahbar va menejer');
  });

  it('buyurtma raqami bo‘lsa — ko‘rsatkich emas, buyurtma kuzatuvi', async () => {
    const [p] = await propose('#452 30 daqiqa tursa xabar ber', []);
    expect(p.type).toBe('watch_order');
  });

  it('kuzatuvni to‘xtatish: faqat o‘z ochiq kuzatuvlari, yo‘q bo‘lsa sababi', async () => {
    const none = await outcome('tushum kuzatuvini to‘xtat', []);
    expect(none.rejected[0]).toContain('ochiq eslatma ham, kuzatuv ham yo‘q');
    metricWatches.listOpen.mockResolvedValueOnce([
      { id: 'w1', metric: 'revenue', direction: 'below', threshold: 1e6 },
      { id: 'w2', metric: 'orders_created', direction: 'below', threshold: 20 },
    ]);
    const [p] = await propose('tushum kuzatuvini to‘xtat', []);
    expect(
      p.type === 'stop_metric_watch' && p.params.watches.map((w) => w.id),
    ).toEqual(['w1']);
    await service.confirm(p.token, admin);
    expect(metricWatches.stop).toHaveBeenCalledWith(['w1'], admin);
  });

  it('eslatma va buyurtma kuzatuvini o‘chirish — so‘zga qarab, yangi eslatma bilan adashmaydi', async () => {
    reminders.listOpen.mockResolvedValue([
      { id: 'r1', text: 'Kassani yopish', dueAt: '2026-11-15T13:00:00Z' },
    ]);
    watches.listOpen.mockResolvedValue([
      {
        id: 'o1',
        orderNumber: 15,
        kind: 'stays',
        dueAt: '2026-11-15T13:00:00Z',
      },
    ]);
    const [rem] = await propose('eslatmani bekor qil', []);
    expect(rem.type === 'stop_metric_watch' && rem.params).toMatchObject({
      reminders: [{ id: 'r1' }],
      orderWatches: [],
      watches: [],
    });
    const [ord] = await propose('#15 kuzatuvini to‘xtat', []);
    expect(ord.type === 'stop_metric_watch' && ord.params).toMatchObject({
      reminders: [],
      orderWatches: [{ id: 'o1', orderNumber: 15 }],
    });
    await service.confirm(ord.token, admin);
    expect(watches.cancel).toHaveBeenCalledWith(['o1'], admin);
    // Vaqtli so'rov — yangi eslatma, o'chirish emas.
    respond([]);
    const [created] = await propose(
      'soat 18:00 da #12 ni bekor qilishni eslat',
      [],
    );
    expect(created?.type).toBe('remind_me');
    reminders.listOpen.mockResolvedValue([]);
    watches.listOpen.mockResolvedValue([]);
  });

  it('eslatma vaqti: daqiqa, soat (o‘tgan bo‘lsa — ertaga), chegaradan tashqari — yo‘q', () => {
    const now = new Date('2026-11-14T10:00:00Z'); // Toshkent 15:00
    expect(resolveReminderTime({ minutes: 30 }, now)?.toISOString()).toBe(
      '2026-11-14T10:30:00.000Z',
    );
    expect(resolveReminderTime({ time: '18:30' }, now)?.toISOString()).toBe(
      '2026-11-14T13:30:00.000Z',
    );
    expect(resolveReminderTime({ time: '09:00' }, now)?.toISOString()).toBe(
      '2026-11-15T04:00:00.000Z',
    );
    expect(
      resolveReminderTime({ time: '09:00', date: '2026-11-13' }, now),
    ).toBeNull();
    expect(resolveReminderTime({ minutes: 0 }, now)).toBeNull();
    expect(resolveReminderTime({ minutes: 60 * 24 * 31 }, now)).toBeNull();
    expect(resolveReminderTime({ time: '25:00' }, now)).toBeNull();
    expect(resolveReminderTime({}, now)).toBeNull();
  });

  it('yuvuvchi va haydovchiga faqat O‘ZIGA eslatma; pul amali faqat ofisda, qarz — faqat kassir', () => {
    // Shaxsiy eslatma hech kimga va hech narsaga tegmaydi — boshqa amal yo'q.
    // + o'z eslatma/kuzatuvini o'chirish.
    expect(actionsForRole(UserRole.WASHER)).toEqual([
      'remind_me',
      'stop_metric_watch',
    ]);
    expect(actionsForRole(UserRole.DRIVER)).toEqual([
      'remind_me',
      'stop_metric_watch',
    ]);
    expect(actionsForRole(UserRole.CASHIER)).toEqual([
      'mark_urgent',
      'watch_order',
      'remind_me',
      'message_staff',
      'stop_metric_watch',
      // Pul amallari (owner 2026-12-07) — rahbar o'chirgichi bilan.
      'record_expense',
      'receive_debt',
      'send_pay_link',
    ]);
    expect(actionsForRole(UserRole.OPERATOR)).toContain('assign_driver');
    // Pulni faqat kassir qabul qiladi (0-qoida).
    for (const role of [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
    ]) {
      expect(actionsForRole(role)).not.toContain('receive_debt');
    }
  });

  it('qo‘ng‘iroq vaqti: o‘tmish va noto‘g‘ri sana — ertaga 10:00', () => {
    const now = new Date('2026-10-21T08:00:00Z'); // Toshkent 13:00
    expect(resolveCallTime('2026-10-25', now).toISOString()).toBe(
      '2026-10-25T05:00:00.000Z',
    );
    expect(resolveCallTime('2026-10-01', now).toISOString()).toBe(
      '2026-10-22T05:00:00.000Z',
    );
    expect(resolveCallTime('ertaga', now).toISOString()).toBe(
      '2026-10-22T05:00:00.000Z',
    );
    expect(resolveCallTime('2031-01-01', now).toISOString()).toBe(
      '2026-10-22T05:00:00.000Z',
    );
  });

  it('shoshilinch: taklif → tasdiq → `setUrgent` (ekrandagi bilan bir xil yo‘l)', async () => {
    respond([
      { type: 'mark_urgent', orderRef: '#452', reason: 'Mijoz ertaga ketadi' },
    ]);
    const [p] = await propose(
      '#452 ni shoshilinch qil, mijoz ertaga ketadi',
      [],
    );
    expect(p).toMatchObject({
      type: 'mark_urgent',
      params: { orderNumber: 452, reason: 'Mijoz ertaga ketadi' },
    });
    expect(orders.setUrgent).not.toHaveBeenCalled(); // taklifda hech narsa bajarilmaydi
    const r = await service.confirm(p.token, admin);
    expect(r).toEqual({ ok: true, type: 'mark_urgent', orderNumber: 452 });
    expect(orders.setUrgent).toHaveBeenCalledWith(
      ORDER_ID,
      { isUrgent: true, reason: 'Mijoz ertaga ketadi' },
      admin,
    );
  });

  it('korxona sozlamasi ruxsat bermasa — karta yo‘q, SABAB aytiladi', async () => {
    permissions.can.mockResolvedValue(false);
    respond([{ type: 'mark_urgent', orderRef: '452', reason: 'x' }]);
    const r = await outcome('#452 ni shoshilinch qil', [], {
      ...admin,
      role: UserRole.CASHIER,
    });
    expect(r.proposals).toEqual([]);
    expect(r.rejected[0]).toContain('huquqi yo‘q');
  });

  it('allaqachon shoshilinch yoki yopilgan buyurtmaga karta chiqmaydi', async () => {
    respond([{ type: 'mark_urgent', orderRef: '452', reason: 'x' }]);
    orderRepo.findOne.mockResolvedValue({ ...order, isUrgent: true });
    expect(await outcome('#452 ni shoshilinch qil', [])).toEqual({
      proposals: [],
      rejected: ['№\u00a0452 allaqachon shoshilinch'],
    });
    orderRepo.findOne.mockResolvedValue({
      ...order,
      status: OrderLifecycleStatus.COMPLETED,
    });
    expect(await propose('#452 ni shoshilinch qil', [])).toEqual([]);
  });

  it('qo‘ng‘iroq: faqat ma’lumotda kelgan mijoz; o‘ylab topilgani tashlanadi', async () => {
    respond([
      {
        type: 'schedule_call',
        customerIds: [CUSTOMER_ID, STRANGER_ID],
        note: 'Qaytarish',
      },
    ]);
    const [p] = await propose('ularga qo‘ng‘iroq rejalashtir');
    expect(p.type).toBe('schedule_call');
    expect(p.type === 'schedule_call' && p.params.customers).toEqual([
      { id: CUSTOMER_ID, name: 'Sardor Rahimov' },
    ]);
    followUps.scheduleSalesCall.mockResolvedValue({ scheduled: true });
    expect(await service.confirm(p.token, admin)).toEqual({
      ok: true,
      type: 'schedule_call',
      scheduled: 1,
      skipped: 0,
    });
  });

  it('token boshqa xodimga yaramaydi va soxtalashtirib bo‘lmaydi', async () => {
    respond([{ type: 'mark_urgent', orderRef: '452', reason: 'x' }]);
    const [p] = await propose('#452 ni shoshilinch qil', []);
    await expect(
      service.confirm(p.token, { ...admin, userId: 'u2' }),
    ).rejects.toThrow('tegishli emas');
    const [h, , sig] = p.token.split('.');
    const forged = Buffer.from(
      JSON.stringify({ sub: 'u1', cid: 'c1', type: 'mark_urgent' }),
    ).toString('base64url');
    await expect(
      service.confirm(`${h}.${forged}.${sig}`, admin),
    ).rejects.toThrow('eskirgan');
    expect(orders.setUrgent).not.toHaveBeenCalled();
  });

  it('rol taklifdan keyin o‘zgarsa bajarilmaydi', async () => {
    respond([{ type: 'mark_urgent', orderRef: '452', reason: 'x' }]);
    const [p] = await propose('#452 ni shoshilinch qil', []);
    await expect(
      service.confirm(p.token, { ...admin, role: UserRole.WASHER }),
    ).rejects.toThrow('ruxsat');
  });

  it('model yiqilsa ham aniq so‘rovdan karta chiqadi (Gemini kvotasi tugagan holat)', async () => {
    // Foydalanuvchining haqiqiy savoli: kvota tugagani uchun ilgari karta chiqmasdi.
    llm.generateJson.mockRejectedValue(new Error('429 quota'));
    qb.getMany.mockResolvedValue([{ id: ORDER_ID, orderNumber: 151 }]);
    orderRepo.findOne.mockResolvedValue({ ...order, orderNumber: 151 });
    const [p] = await propose('151 chi buyurtmani shoshilinchga utkaz', []);
    expect(p).toMatchObject({
      type: 'mark_urgent',
      params: { orderNumber: 151 },
    });
  });

  it('raqamsiz shoshilinch so‘rovi — sababi aytiladi', async () => {
    llm.generateJson.mockRejectedValue(new Error('429 quota'));
    const r = await outcome('buyurtmani shoshilinchga o‘tkaz', []);
    expect(r.proposals).toEqual([]);
    expect(r.rejected[0]).toContain('raqami aytilmagan');
  });

  it('kuzatuv: model yiqilsa ham aniq so‘rovdan karta, muddat chegaralanadi', async () => {
    // Foydalanuvchining haqiqiy savoli.
    llm.generateJson.mockRejectedValue(new Error('429 quota'));
    qb.getMany.mockResolvedValue([{ id: ORDER_ID, orderNumber: 151 }]);
    orderRepo.findOne.mockResolvedValue({ ...order, orderNumber: 151 });
    const [p] = await propose(
      'Shu 151 buyurtma yana joyida 1 daqiqa tursa menga xabar ber',
      [],
    );
    expect(p).toMatchObject({
      type: 'watch_order',
      params: {
        orderNumber: 151,
        kind: 'stays',
        minutes: 5,
        requestedMinutes: 1,
        stage: 'washing',
      },
    });
    watches.create.mockResolvedValue({
      dueAt: new Date('2026-10-21T10:00:00Z'),
    });
    expect(await service.confirm(p.token, admin)).toMatchObject({
      type: 'watch_order',
      orderNumber: 151,
    });
    expect(watches.create).toHaveBeenCalledWith(
      { orderId: ORDER_ID, kind: 'stays', minutes: 5 },
      admin,
    );
  });

  it('yopilgan buyurtmani kuzatib bo‘lmaydi — sababi aytiladi', async () => {
    llm.generateJson.mockRejectedValue(new Error('429 quota'));
    orderRepo.findOne.mockResolvedValue({
      ...order,
      status: OrderLifecycleStatus.COMPLETED,
    });
    const r = await outcome('#452 holati o‘zgarsa xabar ber', []);
    expect(r.proposals).toEqual([]);
    expect(r.rejected[0]).toContain('yopilgan');
  });

  it('boshqa amal so‘ralganda model yiqilsa — karta o‘ylab topilmaydi, «hozir tayyorlab bo‘lmadi» aytiladi', async () => {
    llm.generateJson.mockRejectedValue(new Error('kvota'));
    const r = await outcome('ularga qo‘ng‘iroq rejalashtir');
    expect(r.proposals).toEqual([]);
    // Javob modeli «qila olmayman» deb yolg'on aytmasin — sabab promptga tushadi.
    expect(r.rejected).toEqual([
      expect.stringContaining('hozir tayyorlab bo‘lmadi'),
    ]);
  });

  it('model yiqilsa ham eslatma, izoh va xodimga xabar — aniq so‘rovdan karta', async () => {
    llm.generateJson.mockRejectedValue(new Error('kvota'));
    const [rem] = await propose(
      "30 daqiqadan keyin menga Sardorga qo'ng'iroq qilishni eslat",
      [],
    );
    expect(rem.type === 'remind_me' && rem.params.text).toBe(
      "Sardorga qo'ng'iroq qilish",
    );
    const [note] = await propose('#452 izohiga yoz: eshik kodi 1234', []);
    expect(note.type === 'add_order_note' && note.params).toMatchObject({
      orderNumber: 452,
      note: 'eshik kodi 1234',
    });
    const [msg] = await propose(
      'Umid Qodirovga xabar yubor: bugun ertaroq keling',
      [],
    );
    expect(msg.type === 'message_staff' && msg.params).toMatchObject({
      staffId: STAFF_ID,
      text: 'bugun ertaroq keling',
    });
    const none = await outcome('Bobur Aliyevga xabar yubor: salom', []);
    expect(none.rejected[0]).toContain(
      '«Bobur Aliyev» ismli faol xodim topilmadi',
    );
  });

  it('haydovchi biriktirish: nearest_free kandidatidan modelsiz karta', async () => {
    const DRIVER_ID = '44444444-4444-4444-4444-444444444444';
    llm.generateJson.mockRejectedValue(new Error('429 quota'));
    qb.getMany.mockResolvedValue([{ id: ORDER_ID, orderNumber: 452 }]);
    orderRepo.findOne.mockResolvedValue({
      ...order,
      status: OrderLifecycleStatus.PENDING,
      driverId: null,
    });
    const [p] = await propose('#452 ga eng yaqinini biriktir', [
      {
        name: 'nearest_free_drivers',
        ok: true,
        summary: '',
        drivers: [{ id: DRIVER_ID, name: 'Ali Driver' }],
        links: [{ href: `/orders/${ORDER_ID}`, label: '#452', kind: 'order' }],
      },
    ]);
    expect(p).toMatchObject({
      type: 'assign_driver',
      params: {
        orderNumber: 452,
        driverId: DRIVER_ID,
        driverName: 'Ali Driver',
      },
    });
    intake.assignDriver.mockResolvedValue({});
    expect(await service.confirm(p.token, admin)).toEqual({
      ok: true,
      type: 'assign_driver',
      orderNumber: 452,
      driverName: 'Ali Driver',
    });
    expect(intake.assignDriver).toHaveBeenCalledWith(
      ORDER_ID,
      { driverId: DRIVER_ID },
      admin,
    );
  });
});

describe('amal so‘rovidan modelsiz qoralama', () => {
  it('eslatma: «ertaga» / «indinga» kuni hisobga olinadi', () => {
    expect(
      parseReminderRequest('ertaga soat 9:00 da kassani yopishni eslat'),
    ).toMatchObject({ time: '09:00', dayOffset: 1, note: 'kassani yopish' });
    expect(
      parseReminderRequest('indinga 15:00 da Umidga qo‘ng‘iroqni eslat')
        ?.dayOffset,
    ).toBe(2);
    expect(
      parseReminderRequest('soat 18:00 da kassani yopishni eslat')?.dayOffset,
    ).toBeUndefined();
  });

  it('eslatma: nisbiy vaqt, soat, matn — vaqt so‘zlarisiz', () => {
    expect(
      parseReminderRequest(
        "30 daqiqadan keyin menga Sardorga qo'ng'iroq qilishni eslat",
      ),
    ).toEqual({
      minutes: 30,
      time: undefined,
      note: "Sardorga qo'ng'iroq qilish",
    });
    expect(
      parseReminderRequest('2 soatdan keyin kassani tekshirishni eslat')
        ?.minutes,
    ).toBe(120);
    expect(
      parseReminderRequest('soat 15:00 da Umidga qo‘ng‘iroq qilishni eslat'),
    ).toMatchObject({
      time: '15:00',
    });
    expect(parseReminderRequest('Menga eslat')).toBeNull();
    expect(parseReminderRequest('Kassa qanday yopiladi?')).toBeNull();
  });
  it('izoh: raqam va matn', () => {
    expect(
      parseNoteRequest(
        "#2 buyurtma izohiga yoz: mijoz 18:00 dan keyin uyda bo'ladi",
      ),
    ).toEqual({
      orderRef: '2',
      note: "mijoz 18:00 dan keyin uyda bo'ladi",
    });
    expect(parseNoteRequest('#15 ga izoh qo‘sh: eshik kodi 1234')).toEqual({
      orderRef: '15',
      note: 'eshik kodi 1234',
    });
    expect(parseNoteRequest('#15 qayerda?')).toBeNull();
  });
  it('xodimga xabar: ism va matn (ikki nuqtadan keyin)', () => {
    expect(
      parseStaffMessage('Umid Qodirovga xabar yubor: bugun ertaroq keling'),
    ).toEqual({
      name: 'Umid Qodirov',
      text: 'bugun ertaroq keling',
    });
    expect(parseStaffMessage('Bekzodga ayt: #15 ni olib kelsin')).toEqual({
      name: 'Bekzod',
      text: '#15 ni olib kelsin',
    });
    expect(parseStaffMessage('Bekzod qayerda?')).toBeNull();
  });
});
