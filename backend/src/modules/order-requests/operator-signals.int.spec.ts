import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import {
  ownOrderCounts,
  ownOrdersAttention,
  ownOrdersAttentionCounts,
} from '../../common/utils/own-orders-attention';
import { Company } from '../../entities/company.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { Customer } from '../../entities/customer.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Notification } from '../../entities/notification.entity';
import { Order } from '../../entities/order.entity';
import { QualityComplaint } from '../../entities/quality-complaint.entity';
import { User } from '../../entities/user.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { NotificationsService } from '../notifications/notifications.service';
import { OrderRequestsService } from './order-requests.service';

/**
 * Operator o'z ishi haqida biladimi (egasi, 2026-12-27): kechikkan javob, olib
 * qo'yilgan va jim qolgan murojaat, «Menga tegishli» / «Umumiy», o'zi ochgan
 * buyurtmalar. Xabarlar haqiqiy jadvalga yoziladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_operator_signals`,
};
const COMPANY = '56565656-5656-5656-5656-565656565656';
const ROUND_CLOCK =
  '{"hours": {"days": [1,2,3,4,5,6,7], "open": 0, "close": 1440}}';

let ds: DataSource;
let service: OrderRequestsService;
let notifications: NotificationsService;
let boss: User;
let ali: User;
let vali: User;
const push = jest.fn().mockResolvedValue(undefined);
const stream = jest.fn();

const person = (fullName: string, phone: string, role: UserRole) =>
  ds.getRepository(User).save(
    ds.getRepository(User).create({
      companyId: COMPANY,
      fullName,
      phone,
      passwordHash: 'x',
      role,
    }),
  );
const bell = (user: User, type?: string) =>
  ds.getRepository(Notification).find({
    where: { recipientId: user.id, ...(type ? { type } : {}) },
    order: { createdAt: 'DESC' },
  });
const lead = async (
  ago: number,
  patch: Partial<CustomerOrderRequest> = {},
): Promise<CustomerOrderRequest> => {
  const repo = ds.getRepository(CustomerOrderRequest);
  const row = await repo.save(
    repo.create({
      companyId: COMPANY,
      source: 'telegram',
      status: 'pending',
      services: [],
      customerName: `Mijoz ${ago}`,
      ...patch,
    } as Partial<CustomerOrderRequest>),
  );
  await ds.query(
    `UPDATE customer_order_requests
        SET created_at = now() - make_interval(mins => $2), updated_at = now() - make_interval(mins => $2)
      WHERE id = $1`,
    [row.id, ago],
  );
  return row;
};
const as = (user: User) =>
  ({ userId: user.id, companyId: COMPANY, role: user.role }) as never;

beforeAll(async () => {
  const admin = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await admin.initialize();
  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (!exists.length) await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({
      id: COMPANY,
      name: 'Sinov',
      timingRules: { lead_response_minutes: 15 } as never,
      customerBotSettings: JSON.parse(ROUND_CLOCK) as never,
    }),
  );
  boss = await person('Rahbar', '+998940000001', UserRole.COMPANY_ADMIN);
  ali = await person('Ali', '+998940000002', UserRole.OPERATOR);
  vali = await person('Vali', '+998940000003', UserRole.OPERATOR);
  notifications = new NotificationsService(
    ds.getRepository(Notification),
    ds.getRepository(User),
    ds.getRepository(Company),
    { pushToUser: stream } as never,
    { dispatch: jest.fn().mockResolvedValue(undefined) } as never,
    {
      isTypeEnabled: () => Promise.resolve(true),
      isEnabled: () => Promise.resolve(true),
    } as never,
    { sendToUser: push } as never,
    { forRecipients: () => Promise.resolve(new Map()) } as never,
  );
  service = new OrderRequestsService(
    ds.getRepository(CustomerOrderRequest),
    ds.getRepository(Company),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    ds.getRepository(User),
    ds.getRepository(NotificationReminder),
    { requireCompanyId: () => COMPANY } as never,
    notifications,
    new NotificationRecipientsService(ds.getRepository(User), {} as never),
  );
});
afterAll(() => ds?.destroy());
beforeEach(async () => {
  push.mockClear();
  stream.mockClear();
  for (const table of [
    'notifications',
    'notification_reminders',
    'quality_complaints',
    'customer_order_requests',
    'orders',
  ])
    await ds.query(`DELETE FROM ${table}`);
});

describe('murojaat signallari', () => {
  it('muddat o‘tdi — operatorning o‘ziga ham, rahbarga ham; hech kim olmagani — operatorlarga', async () => {
    await lead(20, { ownerId: ali.id });
    await service.slowResponseAlerts(new Date());
    const [late] = await bell(ali, 'order_request_late');
    expect(late.data).toMatchObject({
      msg: 'order_request_late',
      customer: 'Mijoz 20',
      minutes: 20,
    });
    expect(late.shared).toBe(false);
    expect(await bell(vali, 'order_request_late')).toHaveLength(0);
    expect(await bell(boss, 'order_request_late')).toHaveLength(0);
    expect(await bell(boss, 'order_request_slow')).toHaveLength(1);
    // Takrorlanmaydi.
    await service.slowResponseAlerts(new Date());
    expect(await bell(ali, 'order_request_late')).toHaveLength(1);

    await lead(21);
    await lead(22);
    await service.slowResponseAlerts(new Date());
    expect((await bell(vali, 'order_request_late'))[0].data).toMatchObject({
      msg: 'order_request_late_many',
      count: 2,
    });
    // Yana biri — chorak soat ichida hammaga qayta jiringlamaydi, keyin aytiladi.
    await lead(23);
    await service.slowResponseAlerts(new Date());
    expect(await bell(vali, 'order_request_late')).toHaveLength(1);
    await service.slowResponseAlerts(new Date(Date.now() + 15 * 60_000));
    expect(await bell(vali, 'order_request_late')).toHaveLength(2);
  });

  it('rahbar mas’ul bo‘lsa yoki operator yo‘q bo‘lsa — bitta xabar, ikkita emas', async () => {
    await lead(20, { ownerId: boss.id });
    await service.slowResponseAlerts(new Date());
    expect(await bell(boss)).toHaveLength(1);
    await ds.query(`DELETE FROM notifications`);
    await ds.query(`DELETE FROM notification_reminders`);
    await ds.query(
      `UPDATE users SET is_active = false WHERE role = 'operator'`,
    );
    await lead(21);
    await service.slowResponseAlerts(new Date());
    expect((await bell(boss)).map((n) => n.type)).toEqual([
      'order_request_slow',
    ]);
    await ds.query(`UPDATE users SET is_active = true WHERE role = 'operator'`);
  });

  it('murojaat olib qo‘yilsa — oldingi mas’ul biladi; o‘zi bergan bo‘lsa — yo‘q', async () => {
    const a = await lead(1, { ownerId: ali.id });
    jest.spyOn(service, 'findOne').mockResolvedValue({} as never);
    await service.assignLead(a.id, vali.id, as(boss), true);
    expect((await bell(ali))[0].data).toMatchObject({
      msg: 'order_request_taken',
      customer: 'Mijoz 1',
      assignee: 'Vali',
      by: 'Rahbar',
    });
    expect(push).toHaveBeenCalledTimes(2); // Aliga va yangi mas'ulga
    // Bir yo'la ikkinchisi: qo'ng'iroqchada bor, telefonga bormaydi.
    push.mockClear();
    const b = await lead(2, { ownerId: ali.id });
    await service.releaseLead(b.id, as(boss), true);
    expect((await bell(ali))[0].data).toMatchObject({
      msg: 'order_request_released',
    });
    expect(push).not.toHaveBeenCalled();

    const c = await lead(3, { ownerId: ali.id });
    await service.assignLead(c.id, vali.id, as(ali), false);
    expect(await bell(ali)).toHaveLength(2);
  });

  it('mijoz jim qoldi — mas’ulga bitta jim xabar', async () => {
    const days = 5 * 1440;
    const old = new Date(Date.now() - days * 60_000);
    for (const n of [1, 2])
      await lead(days + n, {
        ownerId: ali.id,
        firstContactAt: old,
        handledAt: old,
      });
    expect(await service.autoCloseStale()).toBe(2);
    const list = await bell(ali);
    expect(list).toHaveLength(1);
    expect(list[0].data).toMatchObject({
      msg: 'order_request_silent_many',
      count: 2,
      days: 3,
    });
    expect(push).not.toHaveBeenCalled();
  });

  it('murojaatlar kimda', async () => {
    await lead(1, { ownerId: ali.id });
    await lead(2);
    const out = await service.inboxHolders();
    expect(out.open).toBe(2);
    expect(out.holders.map((h) => [h.kind, h.fullName, h.names[0]])).toEqual([
      ['nobody', null, 'Mijoz 2'],
      ['person', 'Ali', 'Mijoz 1'],
    ]);
  });
});

describe('«Menga tegishli» va «Umumiy»', () => {
  const shortage = (
    missing: number,
  ): Omit<RoutedNotification, 'recipientId'> => ({
    category: 'task' as never,
    type: 'logistics_driver_shortage',
    title: `yana ${missing}`,
    shared: true,
    repeatKey: 'driver_shortage',
    data: { missing },
  });

  it('takror holat operatorda bitta qator bo‘lib yangilanadi, rahbarda avvalgidek', async () => {
    for (const missing of [1, 2, 3])
      await notifications.deliver(
        COMPANY,
        [ali, boss].map((u) => ({ recipientId: u.id, ...shortage(missing) })),
        [],
      );
    const [row, ...more] = await bell(ali);
    expect(more).toHaveLength(0);
    expect(row).toMatchObject({ shared: true, isRead: false, title: 'yana 3' });
    expect(row.data).toMatchObject({ missing: 3, times: 3 });
    expect(await bell(boss)).toHaveLength(3);
    // Telefonga operatorga bir marta, rahbarga uch marta.
    expect(push.mock.calls.filter((c) => c[0] === ali.id)).toHaveLength(1);
    // Qo'ng'iroqcha soni: «Umumiy» sanalmaydi, rahbarda hammasi.
    expect(await notifications.unreadCount(COMPANY, ali.id)).toBe(0);
    expect(await notifications.unreadCount(COMPANY, boss.id)).toBe(3);
    const mine = await notifications.list(COMPANY, ali.id, {
      limit: 20,
      tab: 'mine',
    });
    const shared = await notifications.list(COMPANY, ali.id, {
      limit: 20,
      tab: 'shared',
    });
    expect([mine.items.length, shared.items.length]).toEqual([0, 1]);
    const events = stream.mock.calls
      .filter((c) => c[0] === ali.id)
      .map((c) => c[1] as { quiet?: boolean });
    expect(events.every((e) => e.quiet)).toBe(true);
  });

  it('ertasi kuni sanoq yangidan', async () => {
    await notifications.deliver(
      COMPANY,
      [{ recipientId: ali.id, ...shortage(1) }],
      [],
    );
    await ds.query(
      `UPDATE notifications SET created_at = now() - interval '2 days', data = data || '{"times": 4, "timesDay": "2026-01-01"}'`,
    );
    await notifications.deliver(
      COMPANY,
      [{ recipientId: ali.id, ...shortage(2) }],
      [],
    );
    const rows = await bell(ali);
    expect(rows).toHaveLength(1);
    expect(rows[0].data).toMatchObject({ times: 1 });
    const [{ fresh }] = await ds.query(
      `SELECT created_at > now() - interval '1 minute' AS fresh FROM notifications`,
    );
    expect(fresh).toBe(true);
  });

  it('buyurtma muammosi — ochgan operatorga o‘ziniki, boshqasiga umumiy; rahbar ochgani hammaga', async () => {
    const customer = await ds
      .getRepository(Customer)
      .save(
        ds
          .getRepository(Customer)
          .create({
            companyId: COMPANY,
            fullName: 'M',
            phoneNumber: '+998901110000',
          }),
      );
    const own = await ds
      .getRepository(Order)
      .save(
        ds
          .getRepository(Order)
          .create({
            companyId: COMPANY,
            orderNumber: 1,
            operatorId: ali.id,
            customerId: customer.id,
          }),
      );
    const bosses = await ds
      .getRepository(Order)
      .save(
        ds
          .getRepository(Order)
          .create({
            companyId: COMPANY,
            orderNumber: 2,
            operatorId: boss.id,
            customerId: customer.id,
          }),
      );
    const lost = (orderId: string) =>
      [ali, vali].map((u) => ({
        recipientId: u.id,
        category: 'order' as never,
        type: 'order_item_lost',
        title: 't',
        watch: true,
        data: { orderId },
      }));
    await notifications.deliver(COMPANY, lost(own.id), []);
    expect([(await bell(ali))[0].shared, (await bell(vali))[0].shared]).toEqual(
      [false, true],
    );
    await notifications.deliver(COMPANY, lost(bosses.id), []);
    expect([(await bell(ali))[0].shared, (await bell(vali))[0].shared]).toEqual(
      [false, false],
    );
  });
});

describe('«Siz ochgan buyurtmalar»', () => {
  it('har buyurtma bir marta, eng og‘ir sababi bilan; boshqaniki va joyidagisi yo‘q', async () => {
    const customer = await ds
      .getRepository(Customer)
      .save(
        ds
          .getRepository(Customer)
          .create({
            companyId: COMPANY,
            fullName: 'Gulnora',
            phoneNumber: '+998901110001',
          }),
      );
    const day = (n: number) => new Date(Date.now() + n * 86_400_000);
    let num = 0;
    const order = (patch: Partial<Order>) =>
      ds.getRepository(Order).save(
        ds.getRepository(Order).create({
          companyId: COMPANY,
          orderNumber: ++num,
          operatorId: ali.id,
          customerId: customer.id,
          ...patch,
        }),
      );
    await order({ status: 'packaged' as never, readyAt: day(-1) }); // 1: vaqt kelishilmagan
    await order({ status: 'washing' as never, promisedAt: day(-2) }); // 2: kechikdi
    await order({ status: 'washing' as never, promisedAt: day(2) }); // 3: joyida
    await order({
      status: 'ready_for_delivery' as never,
      readyAt: day(-3),
      promisedAt: day(-2),
      deliveryScheduledAt: day(-1),
    }); // 4
    const rated = await order({
      status: 'completed' as never,
      promisedAt: day(-5),
      readyAt: day(-6),
      customerRating: 2,
    }); // 5
    await order({ status: 'pending' as never, pickupScheduledAt: day(-1) }); // 6
    await order({
      status: 'washing' as never,
      promisedAt: day(-2),
      operatorId: vali.id,
    }); // 7: boshqaniki
    await ds
      .getRepository(QualityComplaint)
      .save(
        ds
          .getRepository(QualityComplaint)
          .create({
            companyId: COMPANY,
            orderId: rated.id,
            status: 'open',
            reason: 'stain',
          }),
      );
    const out = await ownOrdersAttention(ds.manager, {
      companyId: COMPANY,
      operatorId: ali.id,
      now: new Date(),
    });
    expect(out.items.map((o) => [o.orderNumber, o.kind])).toEqual([
      [2, 'late'],
      [4, 'delivery'],
      [6, 'pickup'],
      [5, 'complaint'],
      [1, 'unscheduled'],
    ]);
    expect(out.total).toBe(5);
    expect(out.items[3]).toMatchObject({
      rating: 2,
      reason: 'stain',
      dueAt: null,
      customerName: 'Gulnora',
    });
    const counts = await ownOrdersAttentionCounts(
      ds.manager,
      COMPANY,
      new Date(),
    );
    expect([counts.get(ali.id), counts.get(vali.id)]).toEqual([5, 1]);
    // Bosh sahifadagi kartalar: ochiqlari 1, 2, 3, 4 va 6.
    expect(
      await ownOrderCounts(ds.manager, {
        companyId: COMPANY,
        operatorId: ali.id,
        now: new Date(),
      }),
    ).toEqual({ open: 5, late: 3, unscheduled: 1, complaint: 1 });
    // Bittasi ko'rsatilsa ham jami son to'liq.
    const one = await ownOrdersAttention(ds.manager, {
      companyId: COMPANY,
      operatorId: ali.id,
      now: new Date(),
      limit: 1,
    });
    expect([one.items.length, one.total]).toEqual([1, 5]);
  });
});
