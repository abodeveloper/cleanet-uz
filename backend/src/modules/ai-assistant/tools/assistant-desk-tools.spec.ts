import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantDeskToolsService } from './assistant-desk-tools.service';

const page = (data: unknown[], total = data.length) => ({
  data,
  meta: { total },
});

function make(over: {
  can?: string[];
  query?: (sql: string) => unknown[];
  waivers?: unknown[];
  transfers?: unknown[];
  ready?: unknown[];
  orders?: unknown[];
  items?: unknown[];
  customers?: unknown[];
  bonus?: object;
}) {
  const seen: string[] = [];
  const query = jest.fn((sql: string) => {
    seen.push(sql);
    return Promise.resolve(over.query?.(sql) ?? []);
  });
  const service = new AssistantDeskToolsService(
    { query } as never,
    {
      can: (_c: string, _u: string, _r: string, a: string) =>
        Promise.resolve((over.can ?? []).includes(a)),
    } as never,
    {
      listDecidable: () =>
        Promise.resolve(
          (over.can ?? []).includes('expense_approve')
            ? Array.from({ length: 7 }, () => ({
                amount: 50000,
                category: 'fuel',
                byName: 'Bekzod',
                note: null,
                spentAt: new Date(),
              }))
            : [],
        ),
    } as never,
    { findPendingRequests: () => Promise.resolve(over.waivers ?? []) } as never,
    { listTransfers: () => Promise.resolve(over.transfers ?? []) } as never,
    {
      findAll: () => Promise.resolve(page(over.orders ?? [])),
      findOperatorReadyQueue: () => Promise.resolve(page(over.ready ?? [])),
      getOperatorReadyCounts: () =>
        Promise.resolve({ scheduled: 3, dispatchCustomer: 0 }),
    } as never,
    {
      getWorkshopItems: () =>
        Promise.resolve({ items: over.items ?? [], lines: [] }),
    } as never,
    { findAll: () => Promise.resolve(page(over.customers ?? [])) } as never,
    { view: () => Promise.resolve(over.bonus) } as never,
  );
  return { service, seen };
}
const as = (role: UserRole) =>
  ({ userId: 'u', companyId: 'c', role }) as AuthUser;

describe('approvals_pending — faqat o‘z huquqi yetadigan qarorlar', () => {
  const all = {
    can: ['expense_approve', 'vehicle_manage', 'manager_attendance'],
    waivers: [
      {
        orderNumber: 12,
        amount: '8000.00',
        requestedByName: 'Bekzod',
        reason: 'mayda pul yo‘q',
        createdAt: new Date().toISOString(),
      },
    ],
    transfers: [
      { amount: '100000.00', canConfirm: true, createdAt: new Date() },
      { amount: '900000.00', canConfirm: false, createdAt: new Date() },
    ],
    query: (sql: string) =>
      sql.includes('FROM payments')
        ? [{ name: 'Aziz', n: '2', sum: '70000', since: new Date() }]
        : sql.includes('FROM expenses')
          ? [{ sum: '350000' }]
          : [],
  };

  it('rahbar: chiqim, kechish, topshirish va o‘zi qabul qiladigan o‘tkazma', async () => {
    const { service, seen } = make(all);
    const { summary } = await service.run(as(UserRole.COMPANY_ADMIN), {
      name: 'approvals_pending',
    });
    expect(summary).toContain('jami 11 ta');
    expect(summary).toContain('Chiqim tasdig‘i: 7 ta, jami 350');
    expect(summary).toContain('Yoqilg');
    expect(summary).toContain('mayda pul yo‘q');
    expect(summary).not.toContain('900');
    // Savol yozmaydi: `findPendingHandovers` eski to'lovni tuzatib yozardi.
    expect(seen.every((q) => /^\s*SELECT/.test(q))).toBe(true);
  });

  it('operator pul so‘rovlarini ko‘rmaydi', async () => {
    const { service, seen } = make({ ...all, can: [] });
    const { summary } = await service.run(as(UserRole.OPERATOR), {
      name: 'approvals_pending',
    });
    expect(summary).toContain('kutayotgan ish yo‘q');
    expect(seen.some((q) => q.includes('payments'))).toBe(false);
    expect(seen.some((q) => q.includes('order_return_requests'))).toBe(true);
  });

  it('huquqi yo‘q menejer davomat va qaytarish so‘rovini ko‘rmaydi', async () => {
    const { service, seen } = make({ ...all, can: [] });
    await service.run(as(UserRole.MANAGER), { name: 'approvals_pending' });
    expect(seen).toEqual([]);
  });
});

describe('boshqa tool’lar', () => {
  it('ready_orders: kimga qo‘ng‘iroq qilish va olinadigan pul', async () => {
    const { service } = make({
      ready: [
        {
          id: 'o',
          orderNumber: 7,
          totalAmount: '100000',
          paidAmount: '30000',
          waivedAmount: '0',
          customer: { fullName: 'Kamola' },
          readyAt: new Date(Date.now() - 3 * 86_400_000),
        },
      ],
    });
    const { summary } = await service.run(as(UserRole.OPERATOR), {
      name: 'ready_orders',
    });
    expect(summary).toContain('Kamola');
    expect(summary).toContain('3 kundan beri');
    expect(summary).toMatch(/olinadigan pul 70\s000/);
  });

  it('workshop_now: kim nima qilyapti, navbat alohida', async () => {
    const row = (o: object) => ({
      orderId: 'o',
      orderNumber: 9,
      kindName: 'Gilam',
      lineId: 'all',
      workName: null,
      step: 'washing',
      who: null,
      ...o,
    });
    const { service } = make({
      items: [
        row({
          group: 'active',
          who: { people: [{ name: 'Umid' }], since: new Date().toISOString() },
        }),
        row({ group: 'active', workName: 'Dazmol' }),
        row({ group: 'waiting' }),
      ],
    });
    const { summary } = await service.run(as(UserRole.MANAGER), {
      name: 'workshop_now',
    });
    expect(summary).toContain('- Umid: №\u00a09: 1 ta Gilam, yuvish');
    expect(summary).toContain('kim boshlagani yozilmagan');
    expect(summary).toContain('navbatda kutyapti 1 ta');
  });

  it('customer_bonus: bir nechta mijoz — taxmin qilmaydi', async () => {
    const { service } = make({
      customers: [
        { id: '1', fullName: 'Ali Aliyev' },
        { id: '2', fullName: 'Ali Valiyev' },
      ],
    });
    const { summary } = await service.run(as(UserRole.CASHIER), {
      name: 'customer_bonus',
      params: { customerSearch: 'Ali' },
    });
    expect(summary).toContain('aniqlashtiring');
  });

  it('customer_bonus: dastur o‘chiq — ochiq aytiladi', async () => {
    const { service } = make({
      customers: [{ id: '1', fullName: 'Ali' }],
      bonus: { enabled: false, available: 0, gifts: [], spent: [] },
    });
    const { summary } = await service.run(as(UserRole.CASHIER), {
      name: 'customer_bonus',
      params: { customerSearch: 'Ali' },
    });
    expect(summary).toContain('yoqilmagan');
  });

  it('staff_penalties: xodim bo‘yicha jami va sababi so‘z bilan', async () => {
    const { service } = make({
      query: () => [
        {
          name: 'Umid',
          amount: '20000',
          kind: 'rewash',
          note: null,
          n: 4,
          order_id: 'o',
          day: '12.12',
        },
        {
          name: 'Umid',
          amount: '10000',
          kind: null,
          note: 'kechikdi',
          n: null,
          order_id: null,
          day: '10.12',
        },
      ],
    });
    const { summary } = await service.run(as(UserRole.COMPANY_ADMIN), {
      name: 'staff_penalties',
    });
    expect(summary).toMatch(/Umid: 2 ta, 30\s000/);
    expect(summary).toContain('Qayta yuvish, № 4');
    expect(summary).not.toContain('rewash');
  });
});

describe('my_recent_actions — «buyurtma yaratildimi?» (owner 2026-12-25)', () => {
  const orders = [
    {
      id: 'o45',
      orderNumber: 45,
      status: 'pending',
      createdAt: new Date(),
      customer: { fullName: 'Dilnoza Karimova' },
    },
  ];
  it('kartadan ochilgan buyurtma raqami va holati bilan', async () => {
    const { service, seen } = make({
      orders,
      query: () => [
        {
          type: 'create_order_draft',
          ref_id: 'o45',
          created_at: new Date(),
          order_number: 45,
          full_name: 'Dilnoza Karimova',
        },
      ],
    });
    const r = await service.run(as(UserRole.COMPANY_ADMIN), {
      name: 'my_recent_actions',
    });
    expect(r.summary).toMatch(/Buyurtma ochildi: № 45, mijoz Dilnoza Karimova/);
    expect(r.links?.[0].href).toBe('/orders/o45');
    // Boshqa korxona va boshqa xodimning amali chiqmaydi.
    expect(seen[0]).toMatch(/u\.company_id = \$1 AND u\.user_id = \$2/);
  });

  it('tasdiqlanmagan — shu aytiladi, qo‘lda ochilgani baribir ko‘rinadi', async () => {
    const { service } = make({ orders });
    const r = await service.run(as(UserRole.OPERATOR), {
      name: 'my_recent_actions',
    });
    expect(r.summary).toMatch(/TASDIQLANMAGAN/);
    expect(r.summary).toMatch(/oxirgi ochilgan buyurtmalar:\n- № 45/);
  });
});
