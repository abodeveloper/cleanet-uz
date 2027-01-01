import { join } from 'path';
import { DataSource } from 'typeorm';
import {
  CallDirection,
  CallStatus,
  TelephonyProviderKind,
  UserRole,
} from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { TelephonyCall } from '../../entities/telephony-call.entity';
import { User } from '../../entities/user.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { inboxWaitingSql } from './request-inbox';
import { MissedCallRequestsService } from './missed-call-requests.service';
import { OrderRequestsService } from './order-requests.service';

/**
 * Javobsiz qo'ng'iroq → murojaat, haqiqiy baza ustida (SQL ko'p: oyna,
 * «keyin gaplashildimi», raqam solishtirish, atomar egallash).
 *
 * Postgres ishlab turishi kerak (docker-compose); alohida test bazasi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_missed_calls`,
};

const COMPANY = '33333333-3333-3333-3333-333333333333';
const NOW = new Date('2026-11-18T10:00:00Z');
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

let ds: DataSource;
let service: MissedCallRequestsService;
let requests: OrderRequestsService;
const deliver = jest.fn();
let seq = 0;

async function ensureTestDatabase(): Promise<void> {
  const admin = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.username,
    password: DB.password,
    database: 'postgres',
  });
  await admin.initialize();
  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (exists.length === 0) {
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  }
  await admin.destroy();
}

function call(input: {
  caller: string;
  endedMinutesAgo: number;
  status?: CallStatus;
  direction?: CallDirection;
  callee?: string;
  durationSec?: number;
}) {
  const ended = minutesAgo(input.endedMinutesAgo);
  seq += 1;
  return ds.getRepository(TelephonyCall).save(
    ds.getRepository(TelephonyCall).create({
      companyId: COMPANY,
      provider: TelephonyProviderKind.ZADARMA,
      externalId: `ext-${seq}`,
      direction: input.direction ?? CallDirection.INCOMING,
      status: input.status ?? CallStatus.MISSED,
      callerNumber: input.caller,
      calleeNumber: input.callee ?? '998712000000',
      startedAt: new Date(ended.getTime() - 30_000),
      endedAt: ended,
      durationSec: input.durationSec ?? 0,
    }),
  );
}

const openRequests = () =>
  ds.getRepository(CustomerOrderRequest).find({
    where: { companyId: COMPANY, status: 'pending' },
  });

beforeAll(async () => {
  await ensureTestDatabase();
  ds = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.username,
    password: DB.password,
    database: DB.database,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({
      id: COMPANY,
      name: 'Sinov',
      phone: '+998712000000',
      telephonyEnabled: true,
    }),
  );
  await ds.getRepository(User).save(
    ds.getRepository(User).create({
      companyId: COMPANY,
      fullName: 'Haydovchi',
      phone: '+998933330000',
      passwordHash: 'x',
      role: UserRole.DRIVER,
    }),
  );
  service = new MissedCallRequestsService(
    ds,
    { deliver } as never,
    {
      forLead: jest.fn(
        async (_c: string, owner: string | null, o?: { watch?: boolean }) =>
          owner
            ? { doers: [owner], watchers: [] }
            : { doers: ['op'], watchers: o?.watch ? ['boss'] : [] },
      ),
      byRole: jest.fn().mockResolvedValue(['op']),
      byRoles: jest.fn().mockResolvedValue(['boss']),
    } as never,
  );
  requests = new OrderRequestsService(
    ds.getRepository(CustomerOrderRequest),
    ds.getRepository(Company),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    ds.getRepository(User),
    ds.getRepository(NotificationReminder),
    { requireCompanyId: () => COMPANY } as never,
    { deliver } as never,
    {} as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  deliver.mockReset();
  await ds.query('DELETE FROM telephony_calls');
  await ds.query('DELETE FROM customer_order_requests');
  await ds.query('DELETE FROM orders');
  await ds.query('DELETE FROM customers');
});

describe("javobsiz qo'ng'iroq → murojaat", () => {
  it('notanish raqam: murojaat ochiladi, odam ismsiz «Qiziqqan» bo‘lib saqlanadi, xabar bir marta', async () => {
    const c = await call({ caller: '998901112233', endedMinutesAgo: 5 });
    expect(await service.sweep(NOW)).toBe(1);

    const [r] = await openRequests();
    expect(r.source).toBe('missed_call');
    expect(r.customerPhone).toBe('+998901112233');
    expect(r.missedCalls).toBe(1);
    // «Soxta» natijasi shu odamni o'chira olsin.
    expect(r.newCustomer).toBe(true);
    expect(r.customerName).toBeNull();
    // Kutish qo'ng'iroq PAYTIDAN sanaladi.
    expect(r.createdAt.toISOString()).toBe(minutesAgo(5).toISOString());
    const person = await ds
      .getRepository(Customer)
      .findOneByOrFail({ id: r.customerId! });
    expect(person.nameUnknown).toBe(true);
    expect(person.phoneNumber).toBe('+998901112233');
    expect(person.source).toBe('phone');
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][1][0].data.msg).toBe(
      'missed_call_request_new',
    );

    const linked = await ds
      .getRepository(TelephonyCall)
      .findOneByOrFail({ id: c.id });
    expect(linked.orderRequestId).toBe(r.id);

    // Qayta yurish — qo'ng'iroq allaqachon egallangan.
    expect(await service.sweep(NOW)).toBe(0);
  });

  it("bir raqamdan yana qo'ng'iroq — o'sha murojaatga qo'shiladi, «yana qo'ng'iroq qildi» faqat bajaruvchiga", async () => {
    await call({ caller: '998901112233', endedMinutesAgo: 30 });
    await service.sweep(NOW);
    deliver.mockReset();
    await call({ caller: '+998 90 111-22-33', endedMinutesAgo: 6 });
    await service.sweep(NOW);

    const rows = await openRequests();
    expect(rows).toHaveLength(1);
    expect(rows[0].missedCalls).toBe(2);
    expect(deliver).toHaveBeenCalledTimes(1);
    const sent = deliver.mock.calls[0][1];
    expect(sent.map((n: { recipientId: string }) => n.recipientId)).toEqual([
      'op',
    ]);
    expect(sent[0].data).toMatchObject({
      msg: 'missed_call_request_again',
      count: 2,
    });
  });

  it("mas'uli bor murojaatga yana qo'ng'iroq — xabar faqat mas'ulga", async () => {
    await call({ caller: '998901112233', endedMinutesAgo: 30 });
    await service.sweep(NOW);
    const [row] = await openRequests();
    const owner = (
      await ds.getRepository(User).findOneByOrFail({ role: UserRole.DRIVER })
    ).id;
    await ds
      .getRepository(CustomerOrderRequest)
      .update(row.id, { ownerId: owner });
    deliver.mockReset();
    await call({ caller: '998901112233', endedMinutesAgo: 6 });
    await service.sweep(NOW);

    expect(deliver).toHaveBeenCalledTimes(1);
    expect(
      deliver.mock.calls[0][1].map(
        (n: { recipientId: string }) => n.recipientId,
      ),
    ).toEqual([owner]);
  });

  it('juda yangi (3 daqiqadan kam) va juda eski (2 soatdan ortiq) qo‘ng‘iroq olinmaydi', async () => {
    await call({ caller: '998901112233', endedMinutesAgo: 1 });
    await call({ caller: '998904445566', endedMinutesAgo: 180 });
    expect(await service.sweep(NOW)).toBe(0);
  });

  it('keyin shu raqam bilan gaplashilgan bo‘lsa — murojaat yo‘q', async () => {
    await call({ caller: '998901112233', endedMinutesAgo: 20 });
    // Operator o'zi qayta qo'ng'iroq qildi va ulandi.
    await call({
      caller: '998712000000',
      callee: '998901112233',
      direction: CallDirection.OUTGOING,
      status: CallStatus.ANSWERED,
      endedMinutesAgo: 10,
    });
    expect(await service.sweep(NOW)).toBe(0);
    expect(await openRequests()).toHaveLength(0);
  });

  it('xodim va korxonaning o‘z raqami o‘tkaziladi', async () => {
    await call({ caller: '998933330000', endedMinutesAgo: 5 });
    await call({ caller: '998712000000', endedMinutesAgo: 5 });
    expect(await service.sweep(NOW)).toBe(0);
  });

  it('bazadagi mijoz — murojaatga bog‘lanadi, botdagi ochiq so‘rovga qo‘shiladi', async () => {
    const customer = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Ali Valiyev',
        phoneNumber: '+998901112233',
      }),
    );
    await ds.getRepository(CustomerOrderRequest).save(
      ds.getRepository(CustomerOrderRequest).create({
        companyId: COMPANY,
        customerId: customer.id,
        customerName: customer.fullName,
        customerPhone: customer.phoneNumber,
        source: 'telegram',
        status: 'pending',
      }),
    );
    await call({ caller: '998901112233', endedMinutesAgo: 5 });
    await service.sweep(NOW);

    const rows = await openRequests();
    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe('telegram');
    expect(rows[0].missedCalls).toBe(1);
    // Ochiq murojaatga qo'shildi — yangi murojaat xabari emas, «yana qo'ng'iroq».
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][1][0].data.msg).toBe(
      'missed_call_request_again',
    );
  });

  it('buyurtma ochilganda murojaat yopiladi, mijozga «so‘rovingiz» xabari ketmaydi', async () => {
    await call({ caller: '998901112233', endedMinutesAgo: 5 });
    await service.sweep(NOW);
    const [open] = await openRequests();
    const customer = await ds
      .getRepository(Customer)
      .findOneByOrFail({ id: open.customerId! });
    const order = await ds.getRepository(Order).save(
      ds.getRepository(Order).create({
        companyId: COMPANY,
        orderNumber: 1,
        customerId: customer.id,
      }),
    );
    order.customer = Object.assign(customer, { telegramChatId: '777' });
    deliver.mockReset();
    await requests.convertForOrder(order);
    // Faqat qo'ng'iroq qilgan odamga «so'rovingiz bo'yicha» xabari ketmaydi.
    expect(deliver).not.toHaveBeenCalled();

    const r = await ds
      .getRepository(CustomerOrderRequest)
      .findOneByOrFail({ companyId: COMPANY });
    expect(r.status).toBe('converted');
    expect(r.orderId).toBe(order.id);
    expect(r.firstContactAt).not.toBeNull();
  });

  it('eski yozuv (odamsiz murojaat) — buyurtmada RAQAM bo‘yicha yopiladi va odam bog‘lanadi', async () => {
    await ds.getRepository(CustomerOrderRequest).save(
      ds.getRepository(CustomerOrderRequest).create({
        companyId: COMPANY,
        customerId: null,
        customerPhone: '+998904445566',
        source: 'missed_call',
        status: 'pending',
      }),
    );
    const customer = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Yangi',
        phoneNumber: '+998 90 444 55 66',
      }),
    );
    const order = await ds.getRepository(Order).save(
      ds.getRepository(Order).create({
        companyId: COMPANY,
        orderNumber: 2,
        customerId: customer.id,
      }),
    );
    order.customer = customer;
    await requests.convertForOrder(order);
    const r = await ds
      .getRepository(CustomerOrderRequest)
      .findOneByOrFail({ companyId: COMPANY });
    expect(r.status).toBe('converted');
    expect(r.customerId).toBe(customer.id);
  });

  it('«Soxta» — ismsiz saqlangan odam bazadan o‘chiriladi', async () => {
    await call({ caller: '998901112233', endedMinutesAgo: 5 });
    await service.sweep(NOW);
    const [open] = await openRequests();
    await requests.outcome(open.id, { result: 'fake' }, {
      userId: (
        await ds.getRepository(User).findOneByOrFail({ companyId: COMPANY })
      ).id,
    } as never);
    expect(await ds.getRepository(Customer).count()).toBe(0);
  });

  it('reklama raqamiga qo‘ng‘iroq — murojaat va yangi odam shu reklamaniki', async () => {
    await ds.query('DELETE FROM marketing_campaigns');
    const [campaign] = await ds.query(
      `INSERT INTO marketing_campaigns (company_id, name, channel, code, phone_number)
       VALUES ($1, 'Instagram noyabr', 'instagram', 'abc123', '+998905554433') RETURNING id`,
      [COMPANY],
    );
    await call({
      caller: '998907778899',
      callee: '998905554433',
      endedMinutesAgo: 5,
    });
    await service.sweep(NOW);
    const [r] = await openRequests();
    expect(r.campaignId).toBe(campaign.id);
    const person = await ds
      .getRepository(Customer)
      .findOneByOrFail({ id: r.customerId! });
    expect(person.campaignId).toBe(campaign.id);
    expect(person.source).toBe('instagram');
    expect(person.sourceNote).toBe('Instagram noyabr');
  });

  it('ochiq murojaati bor odam reklama raqamida gaplashsa — murojaat reklamaga yoziladi', async () => {
    await ds.query('DELETE FROM marketing_campaigns');
    const [campaign] = await ds.query(
      `INSERT INTO marketing_campaigns (company_id, name, channel, code, phone_number)
       VALUES ($1, 'Flayer', 'offline', 'fly123', '+998905554433') RETURNING id`,
      [COMPANY],
    );
    await call({ caller: '998907778800', endedMinutesAgo: 40 });
    await service.sweep(NOW);
    expect((await openRequests())[0].campaignId).toBeNull();
    await call({
      caller: '998907778800',
      callee: '998905554433',
      endedMinutesAgo: 20,
      status: CallStatus.ANSWERED,
      durationSec: 60,
    });
    await service.sweepAnswered(NOW);
    const rows = await openRequests();
    expect(rows).toHaveLength(1);
    expect(rows[0].campaignId).toBe(campaign.id);
  });
});

describe("javob berilgan, natijasi yozilmagan qo'ng'iroq → murojaat (2-bosqich)", () => {
  const answered = (
    over: { endedMinutesAgo?: number; durationSec?: number } = {},
  ) =>
    call({
      caller: '998901234500',
      endedMinutesAgo: over.endedMinutesAgo ?? 20,
      status: CallStatus.ANSWERED,
      durationSec: over.durationSec ?? 60,
    });

  it('natija yozilmagan — murojaat «Javob kutmoqda» da, qo‘ng‘iroq bog‘lanadi', async () => {
    const c = await answered();
    expect(await service.sweepAnswered(NOW)).toBe(1);
    const [r] = await openRequests();
    expect(r.source).toBe('call');
    expect(r.channel).toBe('call');
    expect(r.firstContactAt).toBeNull();
    const [{ waiting }] = await ds.query(
      `SELECT ${inboxWaitingSql('r')} IS NOT NULL AS waiting
         FROM customer_order_requests r WHERE r.id = $1`,
      [r.id],
    );
    expect(waiting).toBe(true);
    const linked = await ds
      .getRepository(TelephonyCall)
      .findOneByOrFail({ id: c.id });
    expect(linked.orderRequestId).toBe(r.id);
    // Qayta yurishda ikkinchi murojaat yo'q.
    expect(await service.sweepAnswered(NOW)).toBe(0);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('juda yangi, juda eski yoki qisqa suhbat olinmaydi', async () => {
    await answered({ endedMinutesAgo: 5 });
    await answered({ endedMinutesAgo: 400 });
    await answered({ durationSec: 8 });
    expect(await service.sweepAnswered(NOW)).toBe(0);
  });

  it('operator natijani yozgan bo‘lsa — yangi murojaat yo‘q', async () => {
    const c = await answered();
    await ds.getRepository(CustomerOrderRequest).save(
      ds.getRepository(CustomerOrderRequest).create({
        companyId: COMPANY,
        customerPhone: '+998901234500',
        source: 'call',
        status: 'declined',
        handledAt: new Date(c.startedAt.getTime() + 60_000),
      }),
    );
    expect(await service.sweepAnswered(NOW)).toBe(0);
  });
});

describe('murojaat xabari kimga — forLead (haqiqiy baza)', () => {
  it("mas'ul faol — faqat u; mas'ulsiz — operatorlar (+ kuzatuvchi); operatorsiz — rahbar", async () => {
    const users = ds.getRepository(User);
    const mk = (
      fullName: string,
      phone: string,
      role: UserRole,
      isActive = true,
    ) =>
      users.save(
        users.create({
          companyId: COMPANY,
          fullName,
          phone,
          passwordHash: 'x',
          role,
          isActive,
        }),
      );
    const boss = await mk('Rahbar', '+998930000001', UserRole.COMPANY_ADMIN);
    const leaver = await mk(
      'Ketgan',
      '+998930000002',
      UserRole.OPERATOR,
      false,
    );
    const r = new NotificationRecipientsService(users, {} as never);

    // Operator yo'q — rahbar bajaruvchi, kuzatuvchi yo'q.
    expect(await r.forLead(COMPANY, null, { watch: true })).toEqual({
      doers: [boss.id],
      watchers: [],
    });
    const op = await mk('Operator', '+998930000003', UserRole.OPERATOR);
    expect(await r.forLead(COMPANY, null, { watch: true })).toEqual({
      doers: [op.id],
      watchers: [boss.id],
    });
    expect(await r.forLead(COMPANY, null)).toEqual({
      doers: [op.id],
      watchers: [],
    });
    // Mas'ul — faqat u; ishdan ketgan mas'ul — umumiy qoida.
    expect(await r.forLead(COMPANY, boss.id, { watch: true })).toEqual({
      doers: [boss.id],
      watchers: [],
    });
    expect((await r.forLead(COMPANY, leaver.id)).doers).toEqual([op.id]);
    await users.delete([boss.id, leaver.id, op.id]);
  });
});
