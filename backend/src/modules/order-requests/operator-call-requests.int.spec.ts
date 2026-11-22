import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { OrderRequestsService } from './order-requests.service';

/**
 * Operator qo'ng'irog'i → murojaat (sotuv qo'ng'iroqlari birlashtirilgan):
 * ochiq murojaat bo'lsa o'sha yangilanadi, aks holda `call` manbali
 * yangisi; buyurtma bo'lsa murojaat «Kelishildi».
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_operator_call`,
};
const COMPANY = '55555555-5555-5555-5555-555555555555';

let ds: DataSource;
let service: OrderRequestsService;
let operatorId: string;
let customer: Customer;

async function ensureTestDatabase(): Promise<void> {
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
  if (exists.length === 0)
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
}

const rows = () =>
  ds
    .getRepository(CustomerOrderRequest)
    .find({ where: { companyId: COMPANY } });

beforeAll(async () => {
  await ensureTestDatabase();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }));
  const op = await ds.getRepository(User).save(
    ds.getRepository(User).create({
      companyId: COMPANY,
      fullName: 'Operator Ali',
      phone: '+998933330001',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  operatorId = op.id;
  service = new OrderRequestsService(
    ds.getRepository(CustomerOrderRequest),
    ds.getRepository(Company),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    ds.getRepository(User),
    ds.getRepository(NotificationReminder),
    { requireCompanyId: () => COMPANY } as never,
    { deliver: jest.fn() } as never,
    {} as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  await ds.query('DELETE FROM customer_order_requests');
  await ds.query('DELETE FROM orders');
  await ds.query('DELETE FROM customers');
  customer = await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId: COMPANY,
      fullName: 'Dilnoza',
      phoneNumber: '+998901112233',
    }),
  );
});

describe("operator qo'ng'irog'i → murojaat", () => {
  it('«Keyinroq» — yangi ochiq murojaat: vaqt, sabab, birinchi bog‘lanish', async () => {
    const at = new Date(Date.now() + 86_400_000);
    await service.recordOperatorCall({
      customer,
      userId: operatorId,
      isNewCustomer: true,
      outcome: {
        kind: 'callback',
        callbackAt: at,
        deferReason: 'thinking',
        note: null,
      },
    });
    const [r] = await rows();
    expect(r.source).toBe('call');
    // Kanal tanlanmagan (eski mijoz) — «qo'ng'iroq».
    expect(r.channel).toBe('call');
    expect(r.status).toBe('pending');
    expect(r.callbackAt?.toISOString()).toBe(at.toISOString());
    expect(r.deferReason).toBe('thinking');
    expect(r.handledById).toBe(operatorId);
    expect(r.firstContactAt).not.toBeNull();
    expect(r.newCustomer).toBe(true);
    // Gaplashgan operator — mas'ul (ilgari «Hech kim olmagan — oling» chiqardi).
    expect(r.ownerId).toBe(operatorId);
  });

  it('ochiq murojaat bo‘lsa — ikkinchisi ochilmaydi, o‘sha yangilanadi', async () => {
    await ds.getRepository(CustomerOrderRequest).save(
      ds.getRepository(CustomerOrderRequest).create({
        companyId: COMPANY,
        customerId: customer.id,
        source: 'missed_call',
        status: 'pending',
      }),
    );
    await service.recordOperatorCall({
      customer,
      userId: operatorId,
      isNewCustomer: false,
      // Operator «Do'konga keldi» tanlasa ham ochiq murojaatning kanali qoladi.
      channel: 'walk_in',
      outcome: { kind: 'declined', declineReason: 'price', note: null },
    });
    const all = await rows();
    expect(all).toHaveLength(1);
    expect(all[0].source).toBe('missed_call');
    expect(all[0].channel).toBeNull();
    expect(all[0].status).toBe('declined');
    expect(all[0].declineReason).toBe('price');
    expect(all[0].firstContactById).toBe(operatorId);
  });

  it('buyurtma — ochiq murojaat yo‘q bo‘lsa «Kelishildi» qatori yoziladi', async () => {
    const order = await ds.getRepository(Order).save(
      ds.getRepository(Order).create({
        companyId: COMPANY,
        orderNumber: 1,
        customerId: customer.id,
      }),
    );
    await service.recordOperatorCall({
      customer,
      userId: operatorId,
      isNewCustomer: false,
      channel: 'walk_in',
      outcome: { kind: 'order', order },
    });
    const [r] = await rows();
    expect(r.status).toBe('converted');
    expect(r.channel).toBe('walk_in');
    expect(r.orderId).toBe(order.id);
    // Navbatdagi konvertatsiya (outbox) uni ikkinchi marta yozmaydi.
    expect(await service.convertForOrder(order)).toBe(0);
    expect(await rows()).toHaveLength(1);
  });

  it('rejalashtirilgan qo‘ng‘iroq — gaplashilmagan, ochiq murojaati bor odamga yo‘q', async () => {
    const at = new Date(Date.now() + 3_600_000);
    expect(
      await service.schedulePlannedCall({
        customer,
        userId: operatorId,
        callbackAt: at,
        note: 'qaytmadi',
      }),
    ).toBeTruthy();
    const [r] = await rows();
    expect(r.source).toBe('outreach');
    expect(r.firstContactAt).toBeNull();
    expect(
      await service.schedulePlannedCall({
        customer,
        userId: operatorId,
        callbackAt: at,
        note: null,
      }),
    ).toBeNull();
  });
});

describe('javob tezligi ogohlantirishi', () => {
  it('sozlama yoqilganda — javobsiz murojaat bir marta xabar beradi; gaplashilgani va operator yozgani yo‘q', async () => {
    await ds.query(
      `UPDATE companies SET timing_rules = '{"lead_response_minutes": 30}'::jsonb WHERE id = $1`,
      [COMPANY],
    );
    const deliver = jest.fn();
    const alerts = new OrderRequestsService(
      ds.getRepository(CustomerOrderRequest),
      ds.getRepository(Company),
      ds.getRepository(Order),
      ds.getRepository(Customer),
      ds.getRepository(User),
      ds.getRepository(NotificationReminder),
      { requireCompanyId: () => COMPANY } as never,
      { deliver } as never,
      { byRoles: jest.fn().mockResolvedValue(['boss']) } as never,
    );
    await ds.query('DELETE FROM notification_reminders');
    await ds.query(
      `INSERT INTO customer_order_requests
         (company_id, customer_id, source, status, created_at, first_contact_at)
       VALUES
         ($1, $2, 'missed_call', 'pending', now() - interval '45 minutes', NULL),
         ($1, $2, 'telegram', 'pending', now() - interval '45 minutes', now()),
         ($1, $2, 'call', 'pending', now() - interval '45 minutes', NULL),
         ($1, $2, 'telegram', 'pending', now() - interval '10 minutes', NULL)`,
      [COMPANY, customer.id],
    );
    expect(await alerts.slowResponseAlerts(new Date())).toBe(1);
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][1][0]).toMatchObject({
      type: 'order_request_slow',
      watch: true,
      data: { count: 1, minutes: 30 },
    });
    // Qayta yurish — o'sha murojaat yana sanalmaydi.
    expect(await alerts.slowResponseAlerts(new Date())).toBe(0);
    await ds.query(
      `UPDATE companies SET timing_rules = '{}'::jsonb WHERE id = $1`,
      [COMPANY],
    );
  });
});

describe('javob tezligi — soxta ogohlantirish yo‘q', () => {
  const make = (deliver: jest.Mock) =>
    new OrderRequestsService(
      ds.getRepository(CustomerOrderRequest),
      ds.getRepository(Company),
      ds.getRepository(Order),
      ds.getRepository(Customer),
      ds.getRepository(User),
      ds.getRepository(NotificationReminder),
      { requireCompanyId: () => COMPANY } as never,
      { deliver } as never,
      { byRoles: jest.fn().mockResolvedValue(['boss']) } as never,
    );

  afterEach(async () => {
    await ds.query(
      `UPDATE companies SET timing_rules = '{}'::jsonb,
         customer_bot_settings = '{}'::jsonb WHERE id = $1`,
      [COMPANY],
    );
  });

  it('«Keyinroq» vaqti o‘tib, hech kim natija yozmagan — rahbarga bir marta', async () => {
    await ds.query(
      `UPDATE companies SET timing_rules = '{"lead_response_minutes": 30}'::jsonb WHERE id = $1`,
      [COMPANY],
    );
    await ds.query('DELETE FROM notification_reminders');
    await ds.query('DELETE FROM customer_order_requests');
    await ds.query(
      `INSERT INTO customer_order_requests
         (company_id, customer_id, source, status, created_at, first_contact_at,
          handled_at, callback_at)
       VALUES
         -- va'da 45 daqiqa oldin edi, keyin hech narsa yozilmagan
         ($1, $2, 'call', 'pending', now() - interval '1 day', now() - interval '1 day',
          now() - interval '1 day', now() - interval '45 minutes'),
         -- vaqti o'tdi, lekin operator undan keyin natija yozgan
         ($1, $2, 'call', 'pending', now() - interval '1 day', now() - interval '1 day',
          now() - interval '5 minutes', now() - interval '45 minutes'),
         -- vaqti hali kelmagan
         ($1, $2, 'call', 'pending', now() - interval '1 day', now() - interval '1 day',
          now() - interval '1 day', now() + interval '1 hour')`,
      [COMPANY, customer.id],
    );
    const deliver = jest.fn();
    expect(await make(deliver).slowResponseAlerts(new Date())).toBe(1);
    expect(await make(jest.fn()).slowResponseAlerts(new Date())).toBe(0);
  });

  it('operator urinib ko‘rgan (javob bermadi) murojaat — sanalmaydi', async () => {
    await ds.query(
      `UPDATE companies SET timing_rules = '{"lead_response_minutes": 30}'::jsonb WHERE id = $1`,
      [COMPANY],
    );
    await ds.query('DELETE FROM notification_reminders');
    await ds.query(
      `INSERT INTO customer_order_requests
         (company_id, customer_id, source, status, created_at, attempts)
       VALUES ($1, $2, 'missed_call', 'pending', now() - interval '45 minutes', 1)`,
      [COMPANY, customer.id],
    );
    expect(await make(jest.fn()).slowResponseAlerts(new Date())).toBe(0);
  });

  it('kechasi kelgan murojaat — kutish ochilishdan sanaladi', async () => {
    await ds.query(
      `UPDATE companies SET
         timing_rules = '{"lead_response_minutes": 30}'::jsonb,
         customer_bot_settings = '{"hours": {"days": [1,2,3,4,5,6,7], "open": 540, "close": 1080}}'::jsonb
       WHERE id = $1`,
      [COMPANY],
    );
    await ds.query('DELETE FROM notification_reminders');
    // Toshkent 23:00 (kecha).
    await ds.query(
      `INSERT INTO customer_order_requests
         (company_id, customer_id, source, status, created_at)
       VALUES ($1, $2, 'telegram', 'pending', $3::timestamptz)`,
      [COMPANY, customer.id, '2026-11-18T18:00:00Z'],
    );
    const service = make(jest.fn());
    // 09:20 — ochilganiga 20 daqiqa: hali erta.
    expect(
      await service.slowResponseAlerts(new Date('2026-11-19T04:20:00Z')),
    ).toBe(0);
    // 10:10 — ochilganiga 70 daqiqa: ogohlantirish.
    expect(
      await service.slowResponseAlerts(new Date('2026-11-19T05:10:00Z')),
    ).toBe(1);
  });
});

describe("«Qo'ng'iroq keldi» — bitta odam, bitta murojaat", () => {
  const actor = () => ({ userId: operatorId }) as never;
  const repo = () => ds.getRepository(CustomerOrderRequest);
  const request = (fields: Partial<CustomerOrderRequest>) =>
    repo().save(
      repo().create({
        companyId: COMPANY,
        chatId: null,
        services: [],
        preferredWhen: 'agree',
        status: 'pending',
        ...fields,
      }),
    );

  it('raqam bazada, ochiq murojaati bor — o‘sha ochiladi, tarixga «Qo‘ng‘iroq keldi»', async () => {
    const bot = await request({
      source: 'telegram',
      customerId: customer.id,
      customerPhone: customer.phoneNumber,
      chatId: '777',
    });
    const lookup = await service.phoneLookup('90 111 22 33');
    expect(lookup.customer?.id).toBe(customer.id);
    expect(lookup.openRequest?.id).toBe(bot.id);
    expect(lookup.candidates).toEqual([]);

    const res = await service.startCall({ phone: '+998901112233' }, actor());
    expect(res.id).toBe(bot.id);
    const r = await repo().findOneByOrFail({ id: bot.id });
    expect(r.attemptLog.map((a) => a.result)).toEqual(['call_in']);
    expect(r.ownerId).toBe(operatorId);
    expect(r.callingById).toBe(operatorId);
    // Operator telefonda — gaplashilgan, «Javob kutmoqda» ga tushmaydi.
    expect(r.firstContactAt).not.toBeNull();
    expect(await rows()).toHaveLength(1);
  });

  it('raqam yo‘q — bugun raqamsiz yozgan Instagram murojaati taklif qilinadi, «Shu odam» raqamni unga bog‘laydi', async () => {
    const ig = await request({
      source: 'instagram',
      customerId: null,
      customerPhone: null,
      instagramUsername: 'aziza_home',
    });
    const lookup = await service.phoneLookup('+998904551208');
    expect(lookup.customer).toBeNull();
    expect(lookup.candidates.map((c) => [c.id, c.name])).toEqual([
      [ig.id, '@aziza_home'],
    ]);

    const res = await service.startCall(
      { phone: '+998904551208', requestId: ig.id },
      actor(),
    );
    expect(res.id).toBe(ig.id);
    const r = await repo().findOneByOrFail({ id: ig.id });
    expect(r.customerId).not.toBeNull();
    expect(r.customerPhone).toBe('+998904551208');
    expect(r.attemptLog.map((a) => a.result)).toEqual(['call_in']);
    // Ikkinchi odam va ikkinchi murojaat ochilmaydi.
    expect(await rows()).toHaveLength(1);
    const people = await ds
      .getRepository(Customer)
      .find({ where: { companyId: COMPANY, phoneNumber: '+998904551208' } });
    expect(people).toHaveLength(1);
  });

  it('raqam yo‘q, taklif ham yo‘q — ismsiz odam va operator mas‘ul bo‘lgan yangi murojaat', async () => {
    const res = await service.startCall({ phone: '+998935550011' }, actor());
    const r = await repo().findOneByOrFail({ id: res.id });
    expect(r.source).toBe('call');
    expect(r.status).toBe('pending');
    expect(r.ownerId).toBe(operatorId);
    const person = await ds
      .getRepository(Customer)
      .findOneByOrFail({ id: r.customerId! });
    expect(person.nameUnknown).toBe(true);
    expect(person.phoneNumber).toBe('+998935550011');
  });

  it('murojaat 5 kun oldin ochilgan, bugun yana yozgan bo‘lsa ham taklif qilinadi', async () => {
    const old = await request({
      source: 'instagram',
      customerId: null,
      customerPhone: null,
      instagramUsername: 'eski_yozgan',
    });
    await ds.query(
      `UPDATE customer_order_requests SET created_at = now() - interval '5 days' WHERE id = $1`,
      [old.id],
    );
    const stale = await request({
      source: 'instagram',
      customerId: null,
      customerPhone: null,
      instagramUsername: 'jim_qolgan',
    });
    await ds.query(
      `UPDATE customer_order_requests SET created_at = now() - interval '5 days' WHERE id = $1`,
      [stale.id],
    );
    await ds.getRepository(InstagramMessage).save(
      ds.getRepository(InstagramMessage).create({
        companyId: COMPANY,
        mid: 'mid-1',
        igAccountId: 'acc',
        igsid: 'sender',
        direction: 'in',
        text: 'Yana salom',
        sentAt: new Date(),
        requestId: old.id,
      }),
    );
    const lookup = await service.phoneLookup('+998904551208');
    expect(lookup.candidates.map((c) => c.id)).toEqual([old.id]);
  });

  it('raqami bor murojaatni «Shu odam» qilib bo‘lmaydi', async () => {
    const withPhone = await request({
      source: 'telegram',
      customerId: customer.id,
      customerPhone: customer.phoneNumber,
    });
    await expect(
      service.startCall(
        { phone: '+998904551208', requestId: withPhone.id },
        actor(),
      ),
    ).rejects.toThrow(/allaqachon bor/);
  });

  it('raqam boshqa odamniki bo‘lsa «Shu odam» rad etiladi — jim bog‘lanmaydi', async () => {
    const ig = await request({
      source: 'instagram',
      customerId: null,
      customerPhone: null,
    });
    await expect(
      service.startCall({ phone: '+998901112233', requestId: ig.id }, actor()),
    ).rejects.toThrow(/boshqa odamga/);
  });

  it('«Bosqichlar»: ochiq — holat bo‘yicha, yopilgan — natija bo‘yicha', async () => {
    await request({ source: 'missed_call', customerPhone: '+998907770000' });
    await request({
      source: 'call',
      customerId: customer.id,
      status: 'declined',
      declineReason: 'price',
    });
    await service.startCall({ phone: '+998935550011' }, actor());
    const board = await service.board(7);
    const col = (k: string) => board.columns.find((c) => c.key === k)!;
    expect(col('new').count).toBe(1);
    expect(col('working').count).toBe(1);
    expect(col('lost').count).toBe(1);
    expect(col('converted').count).toBe(0);
  });
});
