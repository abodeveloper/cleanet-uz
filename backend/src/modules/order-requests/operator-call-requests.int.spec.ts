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

  it('reklama raqamiga qo‘ng‘iroq qilgan qiziqqan odam — murojaati ham, o‘zi ham reklamaniki', async () => {
    const [campaign] = await ds.query(
      `INSERT INTO marketing_campaigns (company_id, name, channel, code, phone_number)
       VALUES ($1, 'Banner', 'offline', 'ban123', '+998905554433') RETURNING id`,
      [COMPANY],
    );
    await ds.query(
      `INSERT INTO telephony_calls
         (company_id, provider, external_id, direction, status, caller_number, callee_number, started_at, ended_at, duration_sec)
       VALUES ($1, 'zadarma', 'ad-1', 'incoming', 'answered', '998901112233', '998905554433',
               now() - interval '10 minutes', now() - interval '8 minutes', 120)`,
      [COMPANY],
    );
    // Odam bazada bor, murojaati ochiq, buyurtmasi yo'q.
    await ds.getRepository(CustomerOrderRequest).save(
      ds.getRepository(CustomerOrderRequest).create({
        companyId: COMPANY,
        customerId: customer.id,
        source: 'call',
        status: 'pending',
      }),
    );
    const order = await ds.getRepository(Order).save(
      ds.getRepository(Order).create({
        companyId: COMPANY,
        orderNumber: 7,
        customerId: customer.id,
      }),
    );
    await service.recordOperatorCall({
      customer,
      userId: operatorId,
      isNewCustomer: false,
      outcome: { kind: 'order', order },
    });
    const all = await rows();
    expect(all).toHaveLength(1);
    expect(all[0].campaignId).toBe(campaign.id);
    await service.joinPeopleTick();
    const person = await ds
      .getRepository(Customer)
      .findOneByOrFail({ id: customer.id });
    expect(person.campaignId).toBe(campaign.id);
    // «Qayerdan bildi» — operator so'ragani, reklama uni almashtirmaydi.
    expect(person.source).toBe(customer.source);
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

describe('javob muddati signallari', () => {
  // Tun-kun ochiq: test qaysi soatda yurgizilsa ham bir xil.
  const ROUND_CLOCK =
    '{"hours": {"days": [1,2,3,4,5,6,7], "open": 0, "close": 1440}}';
  let deliver: jest.Mock;
  let service: OrderRequestsService;

  const setup = (minutes: number, bot = ROUND_CLOCK) =>
    ds.query(
      `UPDATE companies SET timing_rules = $2::jsonb, customer_bot_settings = $3::jsonb WHERE id = $1`,
      [COMPANY, JSON.stringify({ lead_response_minutes: minutes }), bot],
    );
  /** `ago` — necha daqiqa oldin so'rov qoldirgan. */
  const lead = async (
    ago: number,
    patch: Partial<CustomerOrderRequest> = {},
  ) => {
    const repo = ds.getRepository(CustomerOrderRequest);
    const row = await repo.save(
      repo.create({
        companyId: COMPANY,
        source: 'telegram',
        status: 'pending',
        services: [],
        customerName: `Mijoz ${ago}`,
        customerPhone: `+9989011${String(ago).padStart(5, '0')}`,
        ...patch,
      } as Partial<CustomerOrderRequest>),
    );
    await ds.query(
      `UPDATE customer_order_requests SET created_at = now() - make_interval(mins => $2) WHERE id = $1`,
      [row.id, ago],
    );
    return row;
  };
  const sent = (type: string) =>
    deliver.mock.calls
      .flatMap(
        (c) =>
          c[1] as {
            recipientId: string;
            type: string;
            data: Record<string, unknown>;
          }[],
      )
      .filter((n) => n.type === type);

  beforeEach(async () => {
    await ds.query('DELETE FROM notification_reminders');
    await ds.query('DELETE FROM customer_order_requests');
    deliver = jest.fn();
    service = new OrderRequestsService(
      ds.getRepository(CustomerOrderRequest),
      ds.getRepository(Company),
      ds.getRepository(Order),
      ds.getRepository(Customer),
      ds.getRepository(User),
      ds.getRepository(NotificationReminder),
      { requireCompanyId: () => COMPANY } as never,
      { deliver } as never,
      {
        byRoles: jest.fn().mockResolvedValue(['boss']),
        forLead: jest.fn((_c: string, owner: string | null) =>
          Promise.resolve({
            doers: owner ? [owner] : ['op1', 'op2'],
            watchers: [],
          }),
        ),
      } as never,
    );
  });
  afterEach(() =>
    ds.query(
      `UPDATE companies SET timing_rules = '{}'::jsonb, customer_bot_settings = '{}'::jsonb WHERE id = $1`,
      [COMPANY],
    ),
  );

  it('tugashiga oz qolganda — mas’ulga, hech kim olmagan bo‘lsa operatorlarga; rahbarga emas', async () => {
    await setup(15);
    await lead(11);
    await lead(12, { ownerId: operatorId });
    await lead(3);
    expect(await service.slowResponseAlerts(new Date())).toBe(0);
    const soon = sent('order_request_soon');
    expect(soon.map((n) => n.recipientId).sort()).toEqual(
      ['op1', 'op2', operatorId].sort(),
    );
    expect(soon.find((n) => n.recipientId === operatorId)!.data).toMatchObject({
      msg: 'order_request_soon',
      customer: 'Mijoz 12',
      left: 3,
    });
    // Har kutish bir marta aytiladi.
    deliver.mockClear();
    await service.slowResponseAlerts(new Date());
    expect(deliver).not.toHaveBeenCalled();
  });

  it('muddat o‘tdi — rahbarga bitta yig‘ma xabar; keyingisi chorak soatdan oldin emas', async () => {
    await setup(15);
    await lead(45);
    await lead(20, { source: 'missed_call' });
    const now = new Date();
    expect(await service.slowResponseAlerts(now)).toBe(2);
    expect(sent('order_request_slow')).toHaveLength(1);
    expect(sent('order_request_slow')[0]).toMatchObject({
      recipientId: 'boss',
      watch: true,
      data: { count: 2, url: '/order-requests/overview' },
    });
    // Yangi kechikkan — navbat band, lekin yo'qolmaydi: keyingi xabarga tushadi.
    await lead(16);
    expect(await service.slowResponseAlerts(now)).toBe(0);
    expect(
      await service.slowResponseAlerts(new Date(now.getTime() + 15 * 60_000)),
    ).toBe(1);
    expect(sent('order_request_slow').at(-1)!.data).toMatchObject({
      msg: 'order_request_slow_one',
      customer: 'Mijoz 16',
    });
  });

  it('odam ishlayotgan murojaat signal bermaydi', async () => {
    await setup(15);
    const past = (min: number) => new Date(Date.now() - min * 60_000);
    // Gaplashilgan; natijasi yozilmagan qo'ng'iroq; urinib ko'rilgan.
    await lead(45, { firstContactAt: past(1) });
    await lead(46, { source: 'call' });
    await lead(47, { source: 'missed_call', attempts: 1, handledAt: past(5) });
    // Va'da vaqti: biri keyin natija yozilgan, biri hali kelmagan.
    const call = { source: 'call' as const, firstContactAt: past(1440) };
    await lead(1440, { ...call, callbackAt: past(45), handledAt: past(5) });
    await lead(1441, { ...call, callbackAt: past(-60), handledAt: past(1440) });
    expect(await service.slowResponseAlerts(new Date())).toBe(0);
    expect(deliver).not.toHaveBeenCalled();
    // Va'da 45 daqiqa oldin edi, keyin hech narsa yozilmagan — rahbarga.
    await lead(1442, { ...call, callbackAt: past(45), handledAt: past(1440) });
    expect(await service.slowResponseAlerts(new Date())).toBe(1);
    expect(sent('order_request_soon')).toHaveLength(0);
  });

  it('mijoz suhbat davomida yana yozib kutsa ham signal bor', async () => {
    await setup(15);
    const row = await lead(300, {
      chatId: 'signal-chat',
      ownerId: operatorId,
      firstContactAt: new Date(Date.now() - 200 * 60_000),
    });
    const say = (direction: string, ago: number) =>
      ds.query(
        `INSERT INTO telegram_chat_messages (company_id, chat_id, request_id, direction, text, by_ai, sent_at)
         VALUES ($1, 'signal-chat', $2, $3, 'x', false, now() - make_interval(mins => $4))`,
        [COMPANY, row.id, direction, ago],
      );
    await say('out', 200);
    await say('in', 30);
    expect(await service.slowResponseAlerts(new Date())).toBe(1);
    expect(sent('order_request_slow')[0]!.data).toMatchObject({
      customer: 'Mijoz 300',
      owner: expect.any(String),
    });
    await ds.query(
      `DELETE FROM telegram_chat_messages WHERE chat_id = 'signal-chat'`,
    );
  });

  it('kechasi kelgan murojaat — vaqti ertalab ochilganda ketadi, kechasi xabar yo‘q', async () => {
    await setup(
      30,
      '{"hours": {"days": [1,2,3,4,5,6,7], "open": 540, "close": 1080}}',
    );
    const row = await lead(1);
    // Toshkent 23:00 (kecha).
    await ds.query(
      `UPDATE customer_order_requests SET created_at = $2::timestamptz WHERE id = $1`,
      [row.id, '2026-11-18T18:00:00Z'],
    );
    const run = (iso: string) => service.slowResponseAlerts(new Date(iso));
    expect(await run('2026-11-18T19:30:00Z')).toBe(0); // 00:30
    expect(await run('2026-11-19T04:20:00Z')).toBe(0); // 09:20
    expect(deliver).not.toHaveBeenCalled();
    expect(await run('2026-11-19T04:26:00Z')).toBe(0); // 09:26 — operatorga
    expect(sent('order_request_soon')).toHaveLength(2);
    expect(await run('2026-11-19T04:31:00Z')).toBe(1); // 09:31 — rahbarga
  });

  it('muddat 0 — signal ham yo‘q', async () => {
    await setup(0);
    await lead(500);
    expect(await service.slowResponseAlerts(new Date())).toBe(0);
    expect(deliver).not.toHaveBeenCalled();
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

  it('«Bosqichlar → Meniki»: o‘ziniki va hech kim olmagani; sonlar kartalardan ko‘p bo‘lsa ham to‘liq', async () => {
    const other = await ds.getRepository(User).save(
      ds.getRepository(User).create({
        companyId: COMPANY,
        fullName: 'Boshqa Operator',
        phone: '+998905550077',
        passwordHash: 'x',
        role: UserRole.OPERATOR,
      }),
    );
    const mine = await service.startCall({ phone: '+998935550011' }, actor());
    await request({ source: 'call', ownerId: other.id });
    await request({
      source: 'call',
      ownerId: operatorId,
      callbackAt: new Date(Date.now() + 3_600_000),
    });
    await request({
      source: 'call',
      ownerId: other.id,
      status: 'converted',
    });
    await request({
      source: 'call',
      ownerId: null,
      handledById: operatorId,
      status: 'converted',
    });
    // Nusxa va «boshqa masala» hech qaysi ustunda sanalmaydi.
    await request({ source: 'call', ownerId: operatorId, status: 'merged' });
    await request({ source: 'call', ownerId: operatorId, status: 'not_order' });
    for (let n = 0; n < 34; n++)
      await request({
        source: 'missed_call',
        customerId: null,
        customerPhone: `+9989077700${String(n).padStart(2, '0')}`,
      });
    const cols = (board: Awaited<ReturnType<typeof service.board>>) =>
      Object.fromEntries(board.columns.map((c) => [c.key, c.count]));
    const own = await service.board(7, operatorId);
    expect(cols(own)).toEqual({
      new: 34,
      ai: 0,
      working: 1,
      later: 1,
      converted: 1,
      lost: 0,
    });
    expect(own.columns[0].items).toHaveLength(30);
    expect(own.columns[2].items.map((i) => i.id)).toEqual([mine.id]);
    expect(cols(await service.board(7))).toMatchObject({
      working: 2,
      converted: 2,
    });
    // Bosh sahifadagi kartalar shu ustunlar bilan bir xil sonni aytadi.
    expect(await service.myStages(operatorId)).toMatchObject({
      new: 34,
      working: 1,
      later: 1,
      converted: 1,
      nextCallAt: expect.any(String),
    });
  });
});
