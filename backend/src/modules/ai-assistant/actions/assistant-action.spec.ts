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
  resolveCallTime,
} from './assistant-actions';

const ORDER_ID = '11111111-1111-1111-1111-111111111111';
const CUSTOMER_ID = '22222222-2222-2222-2222-222222222222';
const STRANGER_ID = '33333333-3333-3333-3333-333333333333';

describe('AI yordamchi amallari', () => {
  const llm = { generateJson: jest.fn() };
  const permissions = { can: jest.fn() };
  const orders = { setUrgent: jest.fn() };
  const intake = { assignDriver: jest.fn() };
  const followUps = { scheduleSalesCall: jest.fn() };
  const watches = { create: jest.fn() };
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
  const service = new AssistantActionService(
    config as never,
    new JwtService({}),
    llm as never,
    permissions as never,
    orders as never,
    intake as never,
    followUps as never,
    watches as never,
    orderRepo as never,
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
        geminiKey: 'k',
        geminiModel: 'm',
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
  });

  it('pulga tegadigan amal yo‘q; yuvuvchi va haydovchiga amal taklif qilinmaydi', () => {
    expect(actionsForRole(UserRole.WASHER)).toEqual([]);
    expect(actionsForRole(UserRole.DRIVER)).toEqual([]);
    expect(actionsForRole(UserRole.CASHIER)).toEqual([
      'mark_urgent',
      'watch_order',
    ]);
    expect(actionsForRole(UserRole.OPERATOR)).toContain('assign_driver');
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
      rejected: ['#452 allaqachon shoshilinch'],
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

  it('boshqa amal so‘ralganda model yiqilsa — jim (o‘ylab topilmaydi)', async () => {
    llm.generateJson.mockRejectedValue(new Error('kvota'));
    expect(await outcome('ularga qo‘ng‘iroq rejalashtir')).toEqual({
      proposals: [],
      rejected: [],
    });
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
        links: [
          { href: `/orders/${ORDER_ID}`, label: '#452', kind: 'order' },
        ],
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
