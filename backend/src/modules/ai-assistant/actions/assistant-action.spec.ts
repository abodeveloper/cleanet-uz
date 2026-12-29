import { JwtService } from '@nestjs/jwt';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  UserRole,
} from '../../../common/enums';
import { COMPANY_ACTIONS } from '../../../common/permissions/action-permissions';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import type { GeminiTurn } from '../gemini.client';
import type { AssistantToolResult } from '../tools/assistant-tool.types';
import { askText } from './direct-command';
import {
  parseNoteRequest,
  parseReminderRequest,
  parseStaffMessage,
} from './explicit-actions';
import { AssistantActionUseService } from './assistant-action-use.service';
import { AssistantActionService } from './assistant-action.service';
import { AssistantCustomerFinderService } from './assistant-customer-finder.service';
import { AssistantChangeActionsService } from './assistant-change-actions.service';
import { AssistantScheduleActionsService } from './assistant-schedule-actions.service';
import { AssistantOrderActionsService } from './assistant-order-actions.service';
import {
  isActionRequest,
  actionsForRole,
  resolveCallTime,
  resolveReminderTime,
  RELEASE_DRIVER_INTENT,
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
    cancelOrder: jest.fn(),
  };
  const intake = { assignDriver: jest.fn() };
  const delivery = { assignDeliveryDriver: jest.fn() };
  const onSite = { assignOnSiteWasher: jest.fn() };
  const complaints = { resolve: jest.fn() };
  const followUps = {
    scheduleSalesCall: jest.fn(),
    handleOperatorCall: jest.fn(),
  };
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
    find: jest.fn(() => Promise.resolve([] as { id: string }[])),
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
    orderBy: () => qb,
    getMany: jest.fn(),
    getOne: jest.fn(),
  };
  const orderRepo = { createQueryBuilder: () => qb, findOne: jest.fn() };
  const config = { get: () => 'test-secret-which-is-long-enough-123' };
  const alerts = {
    countOpen: jest.fn().mockResolvedValue(0),
    assertCanAdd: jest.fn(),
  };
  // Pul amallari — o'z spec'ida.
  const money = {
    propose: jest
      .fn()
      .mockResolvedValue({ proposals: [], rejected: ['money'] }),
    confirm: jest.fn(),
  };
  const customerRow = (id: string, fullName: string, phoneNumber: string) => ({
    id,
    fullName,
    phoneNumber,
    isActive: true,
    isBlacklisted: false,
    nameUnknown: false,
    debtBalance: '0',
  });
  const CUSTOMER_ID_2 = '55555555-5555-5555-5555-555555555555';
  let byPhone: unknown[] = [];
  const customerQb = {
    leftJoinAndSelect: () => customerQb,
    where: () => customerQb,
    andWhere: () => customerQb,
    orderBy: () => customerQb,
    take: () => customerQb,
    getMany: () => Promise.resolve(byPhone),
  };
  const customerRepo = {
    find: jest.fn(),
    createQueryBuilder: () => customerQb,
  };
  const actionUses = {
    insert: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const customers = { markNameUnknown: jest.fn().mockResolvedValue(undefined) };
  const orderActions = new AssistantOrderActionsService(
    orderRepo as never,
    new AssistantCustomerFinderService(customerRepo as never),
    followUps as never,
    orders as never,
    new AssistantActionUseService(actionUses as never),
    llm as never,
    customers as never,
  );
  const reports = { build: jest.fn().mockResolvedValue({}) };
  const customerMessages = {
    propose: jest.fn(() =>
      Promise.resolve({ proposals: [], rejected: ['Qaysi mijozga?'] }),
    ),
  };
  const service = new AssistantActionService(
    config as never,
    new JwtService({}),
    llm as never,
    permissions as never,
    orders as never,
    followUps as never,
    watches as never,
    reminders as never,
    metricWatches as never,
    alerts as never,
    reports as never,
    notifications as never,
    money as never,
    orderActions as never,
    new AssistantScheduleActionsService(
      orderRepo as never,
      orders as never,
      intake as never,
      delivery as never,
      onSite as never,
    ),
    new AssistantChangeActionsService(
      orderRepo as never,
      orders as never,
      { rules: () => Promise.resolve({ promiseHour: 18 }) } as never,
      complaints as never,
    ),
    {} as never,
    {} as never,
    orderRepo as never,
    userRepo as never,
    new AssistantCustomerFinderService(customerRepo as never),
    customerMessages as never,
    new AssistantActionUseService(actionUses as never),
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
    history: GeminiTurn[] = [],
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
      history,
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
    qb.getOne.mockReset();
    jest.clearAllMocks();
    permissions.can.mockResolvedValue(true);
    qb.getMany.mockResolvedValue([{ id: ORDER_ID, orderNumber: 452 }]);
    orderRepo.findOne.mockResolvedValue(order);
    byPhone = [];
    customerRepo.find.mockResolvedValue([
      customerRow(CUSTOMER_ID, 'Sardor Rahimov', '+998901115666'),
      customerRow(CUSTOMER_ID_2, 'Ali Driver', '+998901112222'),
    ]);
  });

  it('amal so‘ralgan savolni taniydi, oddiy savolni emas', () => {
    expect(isActionRequest('#452 ni shoshilinch qil')).toBe(true);
    // Foydalanuvchining haqiqiy iborasi — ilgari tanilmas edi.
    expect(isActionRequest('buyurtmani shoshilinchga utkaz')).toBe(true);
    expect(isActionRequest('#3 ni shoshilinchga o‘tkaz')).toBe(true);
    expect(isActionRequest('shoshilinch qilib qo‘y')).toBe(true);
    expect(isActionRequest('ularga qo‘ng‘iroq rejalashtir')).toBe(true);
    expect(isActionRequest('#452 ga haydovchini biriktir')).toBe(true);
    expect(isActionRequest('shoshilinch buyurtma nima degani?')).toBe(false);
    expect(isActionRequest('qancha qarz bor')).toBe(false);
    expect(isActionRequest('#452 izohiga yoz: 18:00 dan keyin')).toBe(true);
    expect(isActionRequest('menga soat 15:00 da eslat')).toBe(true);
    expect(isActionRequest('Umidga xabar yubor: gilamni tez yuvsin')).toBe(
      true,
    );
    // Pul, buyurtma ochish va bekor qilish — `direct-command.ts` da.
    expect(isActionRequest('bu oy 12 ta bekor qilingan buyurtma')).toBe(false);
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

  const duplicate = Object.assign(new Error('duplicate key'), {
    code: '23505',
  });

  /** Suhbat: har javobdan keyin tarix ilovadagidek to'ldiriladi. */
  const dialog = () => {
    const h: GeminiTurn[] = [];
    return async (text: string) => {
      const r = await outcome(text, [], admin, h);
      const said =
        r.ask ?? (r.proposals.length ? { id: 'create_ready' } : null);
      h.push(
        { role: 'user', text },
        {
          role: 'assistant',
          text: said ? askText(said as never, 'uz-latn') : r.rejected.join(' '),
        },
      );
      return r;
    };
  };
  const extracted = (d: Record<string, string>) =>
    llm.generateJson.mockResolvedValue({ data: d, model: 'm', tried: ['m'] });

  it('buyurtma ochish: yetishmaganini BIR marta so‘raydi, «bilmayman» to‘xtatmaydi', async () => {
    llm.generateJson.mockRejectedValue(new Error('model yo‘q'));
    const say = dialog();
    expect((await say('Sardorga buyurtma och: 2 ta gilam')).ask).toEqual({
      id: 'create_details',
      missing: ['address', 'pickup'],
    });
    const [p] = (await say('bilmayman')).proposals;
    expect(p).toMatchObject({
      type: 'create_order_draft',
      params: {
        customerId: CUSTOMER_ID,
        customerName: 'Sardor Rahimov',
        phoneTail: '5666',
        newCustomer: false,
        mode: 'workshop',
        note: '2 ta gilam',
        unknown: ['address', 'time'],
      },
    });

    followUps.handleOperatorCall.mockResolvedValue({
      order: { id: 'new-order', orderNumber: 453 },
    });
    expect(await service.confirm(p.token, admin)).toEqual({
      ok: true,
      type: 'create_order_draft',
      orderId: 'new-order',
      orderNumber: 453,
      customerName: 'Sardor Rahimov',
    });
    // Ekrandagi «Yangi buyurtma» yo'li, BUYUMSIZ — m² xizmat o'lchamsiz rad etilardi.
    const [dto] = followUps.handleOperatorCall.mock.calls[0];
    expect(dto).toMatchObject({
      customerId: CUSTOMER_ID,
      outcome: 'order',
      notes: '2 ta gilam',
    });
    expect(dto).not.toHaveProperty('items');

    actionUses.insert.mockRejectedValueOnce(duplicate);
    await expect(service.confirm(p.token, admin)).rejects.toThrow(
      'Bu karta allaqachon bajarilgan',
    );
  });

  it('buyurtma ochish: yangi mijoz — manzil, vaqt va ikkinchi raqam o‘z maydoniga', async () => {
    const say = dialog();
    expect((await say('yangi buyurtma yarat')).ask?.id).toBe('create_customer');
    expect((await say('90 123 56 66, 901235667')).ask?.id).toBe('create_name');
    extracted({
      name: 'Aziz Karimov',
      items: '3 ta gilam',
      address: 'Chilonzor 5, 12-uy',
      when: 'ertaga 14 dan 17 gacha',
      note: '',
    });
    const [p] = (
      await say(
        'Aziz Karimov, Chilonzor 5, 12-uy, ertaga 14 dan 17 gacha, 3 ta gilam',
      )
    ).proposals;
    expect(p.params).toMatchObject({
      customerId: null,
      customerName: 'Aziz Karimov',
      newCustomer: true,
      phone: '+998901235666',
      phone2: '+998901235667',
      address: 'Chilonzor 5, 12-uy',
      note: '3 ta gilam',
      window: { kind: 'range' },
    });
    expect(p.params).not.toHaveProperty('unknown');
    // Modelga telefon raqami ketmaydi.
    expect(JSON.stringify(llm.generateJson.mock.calls)).not.toMatch(/123566/);

    followUps.handleOperatorCall.mockResolvedValue({
      order: { id: 'o2', orderNumber: 454 },
    });
    await service.confirm(p.token, admin);
    const [dto] = followUps.handleOperatorCall.mock.calls[0];
    expect(dto).toMatchObject({
      newCustomer: {
        fullName: 'Aziz Karimov',
        phoneNumber: '+998901235666',
        phoneNumber2: '+998901235667',
        address: 'Chilonzor 5, 12-uy',
        source: 'unknown',
      },
      pickupWindowKind: 'range',
    });
    expect(customers.markNameUnknown).not.toHaveBeenCalled();
  });

  it('buyurtma ochish: model uydirgan manzil va ism kartaga tushmaydi', async () => {
    extracted({
      name: 'Sardor',
      items: '2 ta gilam',
      address: 'Yunusobod 7-kvartal 15-uy',
      when: 'ertaga soat 10 da',
      note: '',
    });
    const r = await outcome('Sardorga buyurtma och, 2 ta gilam', []);
    expect(r.ask).toEqual({
      id: 'create_details',
      missing: ['address', 'pickup'],
    });
  });

  it('buyurtma ochish: ismini ham bilmasa — raqam bilan, «ismi noma’lum»', async () => {
    llm.generateJson.mockRejectedValue(new Error('model yo‘q'));
    const say = dialog();
    expect((await say('901235666 ga buyurtma och')).ask?.id).toBe(
      'create_name',
    );
    expect((await say('ismini bilmayman')).ask?.id).toBe('create_details');
    const [p] = (await say('bilmayman')).proposals;
    expect(p.params).toMatchObject({
      customerName: '+998901235666',
      nameUnknown: true,
      unknown: ['name', 'address', 'time'],
    });
    followUps.handleOperatorCall.mockResolvedValue({
      order: { id: 'o3', orderNumber: 455 },
    });
    await service.confirm(p.token, admin);
    expect(customers.markNameUnknown).toHaveBeenCalledWith('+998901235666');
  });

  it('buyurtma ochish: karta chiqqach tuzatish; ochilgan bo‘lsa — ikkinchisi yo‘q', async () => {
    llm.generateJson.mockRejectedValue(new Error('model yo‘q'));
    const say = dialog();
    await say('Sardorga buyurtma och, 2 ta gilam, manzili Chilonzor 5');
    const first = (await say('ertaga')).proposals[0];
    expect(first.params).toMatchObject({ window: { kind: 'day' } });
    const second = (await say('vaqti ertaga 15:00 bo‘lsin')).proposals[0];
    expect(second.params).toMatchObject({
      address: 'Chilonzor 5',
      window: { kind: 'exact' },
    });
    // Birinchi karta bosildi — ikkinchi karta ham, yangi tuzatish ham rad.
    qb.getOne.mockResolvedValue({ orderNumber: 460, operatorId: 'u1' });
    await expect(service.confirm(second.token, admin)).rejects.toThrow(
      '№ 460 hozirgina ochildi',
    );
    expect(followUps.handleOperatorCall).not.toHaveBeenCalled();
    expect((await say('vaqti 16:00')).rejected[0]).toContain(
      '№ 460 allaqachon ochilgan',
    );
  });

  it('buyurtma ochish: to‘liq bo‘lmagan raqam va o‘tgan vaqt qayta so‘raladi', async () => {
    llm.generateJson.mockRejectedValue(new Error('model yo‘q'));
    expect((await outcome('90 111 22 6 ga buyurtma och', [])).ask).toEqual({
      id: 'create_phone',
      options: ['90 111 22 6'],
    });
    expect(
      (
        await outcome(
          'Sardorga buyurtma och, manzili Chilonzor 5, 01.01.2020 kuni',
          [],
        )
      ).ask?.id,
    ).toBe('create_time');
  });

  it('buyurtma ochish: olib kelinmagan buyurtmasi bor va ism boshqa — ogohlantiradi', async () => {
    llm.generateJson.mockRejectedValue(new Error('model yo‘q'));
    byPhone = [customerRow(CUSTOMER_ID, 'Sardor Rahimov', '+998901235666')];
    orderRepo.findOne.mockResolvedValue({ id: 'old', orderNumber: 440 });
    const [p] = (
      await outcome('901235666 ga buyurtma och, ismi Botir, bilmayman', [])
    ).proposals;
    expect(p.params).toMatchObject({
      customerId: CUSTOMER_ID,
      openOrder: { orderNumber: 440 },
      saidName: 'Botir',
    });
  });

  it('buyurtma ochish: «bekor qil» suhbatni to‘xtatadi', async () => {
    const say = dialog();
    await say('yangi buyurtma och');
    const r = await say('bekor qil');
    expect(r).toMatchObject({ ask: { id: 'stopped' }, proposals: [] });
    expect((await say('901235666')).ask).toBeUndefined();
  });

  it('buyurtma ochish: topilmasa, bir nechta bo‘lsa yoki familiya boshqa bo‘lsa — so‘raydi', async () => {
    llm.generateJson.mockRejectedValue(new Error('model yo‘q'));
    expect((await outcome('Kamolaga buyurtma och', [])).ask?.id).toBe(
      'create_not_found',
    );
    expect((await outcome('Sardor Karimovga buyurtma och', [])).ask?.id).toBe(
      'create_not_found',
    );
    customerRepo.find.mockResolvedValue([
      customerRow(CUSTOMER_ID, 'Sardor Rahimov', '+998901115666'),
      customerRow(CUSTOMER_ID_2, 'Сардор Алиев', '+998901112222'),
    ]);
    const say = dialog();
    expect((await say('Sardorga buyurtma och')).ask).toEqual({
      id: 'create_many',
      options: ['Sardor Rahimov (…5666)', 'Сардор Алиев (…2222)'],
    });
    // Oxirgi 4 raqam bilan davom.
    expect((await say('2222')).ask?.id).toBe('create_details');
    const [p] = (await say('bilmayman')).proposals;
    expect(p.params).toMatchObject({ customerId: CUSTOMER_ID_2 });
  });

  it('buyurtma ochish: saqlangach xato bo‘lsa ikkinchi buyurtma ochilmaydi', async () => {
    const [p] = await propose('Sardorga buyurtma och, bilmayman', []);
    orderRepo.findOne
      .mockResolvedValueOnce({ id: 'old', orderNumber: 1 })
      .mockResolvedValueOnce({ id: 'saved', orderNumber: 2 });
    followUps.handleOperatorCall.mockRejectedValueOnce(new Error('jurnal'));
    expect(await service.confirm(p.token, admin)).toMatchObject({
      orderId: 'saved',
    });
    expect(actionUses.delete).not.toHaveBeenCalled();
    // Buyurtma ochilmagan bo'lsa — xato chiqadi, karta qayta bosiladi.
    orderRepo.findOne.mockResolvedValue({ id: 'old', orderNumber: 1 });
    followUps.handleOperatorCall.mockRejectedValueOnce(new Error('tarmoq'));
    await expect(service.confirm(p.token, admin)).rejects.toThrow('tarmoq');
    expect(actionUses.delete).toHaveBeenCalled();
  });

  it('buyurtma ochish: menejerda ikkala huquq ham kerak', async () => {
    const manager = { ...admin, role: UserRole.MANAGER };
    permissions.can.mockImplementation(
      (_c: string, _u: string, _r: string, action: string) =>
        Promise.resolve(action !== COMPANY_ACTIONS.MANAGER_CUSTOMERS),
    );
    const r = await outcome('Sardorga buyurtma och', [], manager);
    expect(r.rejected[0]).toContain('huquqi yo‘q');
  });

  it('bekor qilish: sabab xodimning so‘zidan, turi aniqlanadi, bir martalik', async () => {
    orders.cancelOrder.mockResolvedValue({ id: ORDER_ID, orderNumber: 452 });
    const [p] = await propose('#452 ni bekor qil, narxi qimmat dedi', []);
    expect(p).toMatchObject({
      type: 'cancel_order',
      params: {
        orderId: ORDER_ID,
        orderNumber: 452,
        category: 'price',
        reason: 'narxi qimmat dedi',
      },
    });
    expect(llm.generateJson).not.toHaveBeenCalled();
    expect(await service.confirm(p.token, admin)).toMatchObject({
      ok: true,
      type: 'cancel_order',
      orderNumber: 452,
    });
    expect(orders.cancelOrder).toHaveBeenCalledWith(
      ORDER_ID,
      { category: 'price', reason: 'narxi qimmat dedi' },
      admin,
    );
    actionUses.insert.mockRejectedValueOnce(duplicate);
    await expect(service.confirm(p.token, admin)).rejects.toThrow(
      'Bu karta allaqachon bajarilgan',
    );
  });

  it('bekor qilish: sababsiz — so‘raydi; to‘langan yoki yakunlangan — karta yo‘q', async () => {
    const asked = await outcome('12 ni bekor qil', []);
    expect(asked.ask?.id).toBe('cancel_reason');
    const [p] = (
      await outcome('mijoz fikridan qaytdi', [], admin, [
        { role: 'user', text: '12 ni bekor qil' },
        { role: 'assistant', text: askText(asked.ask!, 'ru') },
      ])
    ).proposals;
    expect(p.params).toMatchObject({
      reason: 'mijoz fikridan qaytdi',
      category: 'customer_refused',
    });
    orderRepo.findOne.mockResolvedValueOnce({ ...order, paidAmount: '50000' });
    expect(
      (await outcome('#452 ni bekor qil, xato', [])).rejected[0],
    ).toContain('pulni qaytaring');
    orderRepo.findOne.mockResolvedValueOnce({
      ...order,
      status: OrderLifecycleStatus.COMPLETED,
    });
    expect(
      (await outcome('#452 ni bekor qil, xato', [])).rejected[0],
    ).toContain('yakunlangan');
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
        text: 'Gilamni tez yuving',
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
        text: 'Gilamni tez yuving',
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
    expect(resolveReminderTime({ minutes: 60 * 24 * 367 }, now)).toBeNull();
    expect(resolveReminderTime({ time: '25:00' }, now)).toBeNull();
    expect(resolveReminderTime({}, now)).toBeNull();
  });

  it('yuvuvchi va haydovchi: o‘ziga eslatma, idoraga xabar, O‘Z pulidan chiqim; qarz — faqat kassir', () => {
    // Shaxsiy eslatma hech kimga va hech narsaga tegmaydi — boshqa amal yo'q
    // (buyurtma kuzatuvi ham hech narsani o'zgartirmaydi).
    // + o'z eslatma/kuzatuvini o'chirish.
    // Chiqim — ekranda ham hamma yozadi; dala xodimida faqat o'z puli,
    // tasdiq kutadi (`resolvePaidBy`). Idoraga xabar hech narsani o'zgartirmaydi.
    for (const role of [UserRole.WASHER, UserRole.DRIVER]) {
      expect(actionsForRole(role)).toEqual([
        'watch_order',
        'remind_me',
        // Haydovchi o'z buyurtmasi mijoziga yozadi, yuvuvchi — yo'q.
        ...(role === UserRole.DRIVER ? ['message_customer'] : []),
        'tell_office',
        'stop_metric_watch',
        'record_expense',
      ]);
    }
    expect(actionsForRole(UserRole.CASHIER)).toEqual([
      'mark_urgent',
      'watch_order',
      'remind_me',
      'message_staff',
      'tell_office',
      'stop_metric_watch',
      // Pul amallari (owner 2026-12-07) — rahbar o'chirgichi bilan.
      'record_expense',
      'receive_debt',
      'send_pay_link',
      // Kim nimani hal qilishi — so'rovlar ro'yxatining o'zida.
      'decide_request',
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
    userRepo.findOne.mockResolvedValue({
      id: DRIVER_ID,
      role: UserRole.DRIVER,
    });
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

  it('tayyor buyurtmada haydovchi YETKAZISHGA, joyida yuvishda — yuvuvchi', async () => {
    const WHO = '44444444-4444-4444-4444-444444444444';
    llm.generateJson.mockRejectedValue(new Error('429 quota'));
    qb.getMany.mockResolvedValue([{ id: ORDER_ID, orderNumber: 452 }]);
    const run = async (o: object, role: UserRole) => {
      orderRepo.findOne.mockResolvedValue({ ...order, ...o });
      userRepo.findOne.mockResolvedValue({ id: WHO, role });
      const { proposals, rejected } = await service.propose({
        message: '#452 ga Alini biriktir',
        user: admin,
        llm: {} as never,
        history: [],
        toolResults: [
          {
            name: 'nearest_free_drivers',
            ok: true,
            summary: '',
            drivers: [{ id: WHO, name: 'Ali' }],
          },
        ],
      });
      if (proposals[0]) await service.confirm(proposals[0].token, admin);
      return rejected[0];
    };
    await run({ status: OrderLifecycleStatus.IN_STORAGE }, UserRole.DRIVER);
    expect(delivery.assignDeliveryDriver).toHaveBeenCalledWith(
      ORDER_ID,
      { deliveryDriverId: WHO },
      admin,
    );
    const visit = {
      status: OrderLifecycleStatus.PENDING,
      fulfillmentMode: OrderFulfillmentMode.ON_SITE,
    };
    expect(await run(visit, UserRole.DRIVER)).toContain('joyida yuvuvchi');
    await run(visit, UserRole.ON_SITE_WASHER);
    expect(onSite.assignOnSiteWasher).toHaveBeenCalledWith(
      ORDER_ID,
      { onSiteWasherId: WHO },
      admin,
    );
    expect(
      await run({ status: OrderLifecycleStatus.WASHING }, UserRole.DRIVER),
    ).toContain('hali tayyor emas');
  });

  describe('aniq so‘rov — modelsiz (`proposeExplicit`)', () => {
    const explicit = (message: string, user = admin) =>
      service.proposeExplicit(message, user);
    beforeEach(() => {
      llm.generateJson.mockReset();
      permissions.can.mockResolvedValue(true);
      qb.getMany.mockResolvedValue([order]);
      byPhone = [];
      customerRepo.find.mockResolvedValue([]);
    });
    afterEach(() => expect(llm.generateJson).not.toHaveBeenCalled());

    it.each([
      ['№ 452 ni shoshilinch qil', 'mark_urgent'],
      ['452 ni shoshilinch qil', 'mark_urgent'],
      ['№ 452 ни шошилинч қил', 'mark_urgent'],
      ['№ 452 izohiga yoz: eshik kodi 45', 'add_order_note'],
      ['ertaga soat 9 da hisobotni eslat', 'remind_me'],
      ['Umidga ayt: ertaga erta kelsin', 'message_staff'],
      ['№ 452 30 daqiqa tursa xabar ber', 'watch_order'],
    ])('%s → %s', async (q, type) => {
      const r = await explicit(q);
      expect(r?.proposals.map((p) => p.type)).toEqual([type]);
    });

    it('eslatma matnidagi «shoshilinch qil» alohida amal emas', async () => {
      const r = await explicit('Umidga ayt: № 452 ni shoshilinch qilsin');
      expect(r?.proposals.map((p) => p.type)).toEqual(['message_staff']);
    });

    it('huquq yo‘q bo‘lsa sababi aytiladi', async () => {
      permissions.can.mockResolvedValue(false);
      const r = await explicit('№ 452 ni shoshilinch qil', {
        ...admin,
        role: UserRole.OPERATOR,
      });
      expect(r?.proposals).toEqual([]);
      expect(r?.rejected[0]).toContain('huquqi yo‘q');
    });

    it.each([
      '№ 452 ni shoshilinch qil va Umidga ayt',
      '№ 452 shoshilinchmi?',
      // Nimani — suhbatdan bilinadi: matnni model yozadi.
      '30 daqiqadan keyin eslat',
    ])('noaniq yoki bir nechta ish modelga qoladi: %s', async (q) => {
      expect(await explicit(q)).toBeNull();
    });

    it('hammaga xabar: kartada son, haydovchiga ruxsat yo‘q', async () => {
      userRepo.find.mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }] as never);
      const r = await explicit('hammaga ayt: ertaga soat 8 da yig‘ilish');
      expect(r?.proposals[0]).toMatchObject({
        type: 'message_group',
        params: { group: 'all', count: 2, text: 'Ertaga soat 8 da yig‘ilish' },
      });
      const no = await explicit('hammaga ayt: ertaga yig‘ilish', {
        ...admin,
        role: UserRole.DRIVER,
      });
      expect(no?.proposals).toEqual([]);
      expect(no?.rejected[0]).toMatch(/rahbar, menejer yoki operator/);
    });

    it('«mijozga ayt» — mijozga xabar yo‘li, xodim qidirilmaydi', async () => {
      const r = await explicit('Mijozga ayt kutib tursin');
      expect(customerMessages.propose).toHaveBeenCalledWith(
        expect.objectContaining({ explicit: true, text: 'kutib turing' }),
        expect.anything(),
        expect.any(Function),
      );
      expect(r?.rejected[0]).toMatch(/Qaysi mijozga/);
    });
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
      text: '#15 ni olib keling',
    });
    expect(parseStaffMessage('Bekzod qayerda?')).toBeNull();
  });
});

describe('haydovchini olib tashlash va hisobotni to‘xtatish', () => {
  it.each([
    '№ 16 dan haydovchini olib tashla',
    '№ 16 dan Bekzodni olib tashla',
    'haydovchini № 16 dan olib tashla',
    'сними водителя с заказа 16',
  ])('olib tashlash: %s', (said) => {
    expect(RELEASE_DRIVER_INTENT.test(said)).toBe(true);
    expect(isActionRequest(said)).toBe(true);
  });
  it.each([
    '№ 12 ni shoshilinchdan olib tashla',
    '№ 12 dan izohini olib tashla',
    '№ 12 dan chegirmani olib tashla',
    '№ 16 ga Bekzodni biriktir',
    'haydovchi gilamni olib ketdimi',
  ])('boshqa gap: %s', (said) =>
    expect(RELEASE_DRIVER_INTENT.test(said)).toBe(false),
  );
  it('«hisobotni to‘xtat» — amal, «hisobot ber» — emas', () => {
    expect(isActionRequest('hisobotni to‘xtat')).toBe(true);
    expect(isActionRequest('bu oy hisobotini ko‘rsat')).toBe(false);
  });
});
