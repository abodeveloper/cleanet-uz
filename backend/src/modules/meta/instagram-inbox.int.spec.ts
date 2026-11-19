import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { CompanyInstagramAccount } from '../../entities/company-instagram-account.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { OrderRequestsService } from '../order-requests/order-requests.service';
import { InstagramInboxService } from './instagram-inbox.service';

/**
 * Instagram Direct → murojaat: bitta odamdan bir nechta xabar — BITTA
 * murojaat, takror `mid` yozilmaydi, notanish hisob jim o'tiladi, echo
 * murojaat ochmaydi, raqam yozilganda odam bazaga qo'shiladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_instagram`,
};
const COMPANY = '66666666-6666-6666-6666-666666666666';
const IG = '178414000000001';

let ds: DataSource;
let inbox: InstagramInboxService;
let requests: OrderRequestsService;
const deliver = jest.fn();
const userProfile = jest.fn();

async function ensureTestDatabase(): Promise<void> {
  const admin = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await admin.initialize();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [
    DB.database,
  ]);
  if (exists.length === 0) await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
}

function webhook(
  mid: string,
  opts: { text?: string; from?: string; echo?: boolean; account?: string } = {},
) {
  const account = opts.account ?? IG;
  const user = opts.from ?? 'igsid-1';
  return {
    object: 'instagram',
    entry: [
      {
        id: account,
        time: 1,
        messaging: [
          {
            sender: { id: opts.echo ? account : user },
            recipient: { id: opts.echo ? user : account },
            timestamp: Date.now(),
            message: {
              mid,
              text: opts.text ?? 'Salom, gilam yuvasizmi?',
              ...(opts.echo ? { is_echo: true } : {}),
            },
          },
        ],
      },
    ],
  };
}

const allRequests = () =>
  ds.getRepository(CustomerOrderRequest).find({ where: { companyId: COMPANY } });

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
  await ds.getRepository(User).save(
    ds.getRepository(User).create({
      companyId: COMPANY,
      fullName: 'Operator Ali',
      phone: '+998933330009',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  await ds.getRepository(CompanyInstagramAccount).save(
    ds.getRepository(CompanyInstagramAccount).create({
      companyId: COMPANY,
      igAccountId: IG,
      username: 'demo_gilam',
      accessToken: 'token',
      subscribed: true,
    }),
  );
  const recipients = {
    byRole: jest.fn().mockResolvedValue(['op']),
    byRoles: jest.fn().mockResolvedValue(['boss']),
  };
  inbox = new InstagramInboxService(
    ds,
    ds.getRepository(CompanyInstagramAccount),
    { userProfile } as never,
    { openValue: (v: string | null) => v } as never,
    { deliver } as never,
    recipients as never,
  );
  requests = new OrderRequestsService(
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
  await ds.query('DELETE FROM instagram_messages');
  await ds.query('DELETE FROM customer_order_requests');
  await ds.query('DELETE FROM customers');
  deliver.mockReset();
  userProfile.mockReset();
  userProfile.mockResolvedValue({ name: 'Dilnoza', username: 'dilnoza_uz' });
});

describe('Instagram Direct → murojaat', () => {
  it('ikki xabar — bitta murojaat, ism va username profildan', async () => {
    expect(await inbox.handleWebhook(webhook('m1'))).toBe(1);
    expect(await inbox.handleWebhook(webhook('m2', { text: '3x4 gilam' }))).toBe(1);
    const rows = await allRequests();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      source: 'instagram',
      status: 'pending',
      instagramSenderId: 'igsid-1',
      instagramUsername: 'dilnoza_uz',
      customerName: 'Dilnoza',
      customerId: null,
    });
    const msgs = await ds.getRepository(InstagramMessage).find({});
    expect(msgs.every((m) => m.requestId === rows[0].id)).toBe(true);
    // Yangi murojaat — operatorga (bajaruvchi) va rahbarga (kuzatuvchi).
    const first = deliver.mock.calls[0][1] as { type: string; watch?: boolean }[];
    expect(first.map((n) => n.type)).toEqual(['instagram_request', 'instagram_request']);
    expect(first[1].watch).toBe(true);
  });

  it('takror mid yozilmaydi, notanish hisob jim o‘tiladi', async () => {
    await inbox.handleWebhook(webhook('dup'));
    expect(await inbox.handleWebhook(webhook('dup'))).toBe(0);
    expect(await inbox.handleWebhook(webhook('x', { account: '999' }))).toBe(0);
    expect(await allRequests()).toHaveLength(1);
    expect(await ds.getRepository(InstagramMessage).count()).toBe(1);
  });

  it('korxonaning o‘zi yozgani (echo) murojaat ochmaydi, ochig‘ida bog‘lanish yoziladi', async () => {
    await inbox.handleWebhook(webhook('e0', { echo: true }));
    expect(await allRequests()).toHaveLength(0);
    await inbox.handleWebhook(webhook('m1'));
    await inbox.handleWebhook(webhook('e1', { echo: true, text: 'Assalomu alaykum!' }));
    const [row] = await allRequests();
    expect(row.firstContactAt).not.toBeNull();
    const out = await ds
      .getRepository(InstagramMessage)
      .findOne({ where: { mid: 'e1' } });
    expect(out).toMatchObject({ direction: 'out', requestId: row.id });
  });

  it('raqam yozilganda odam bazaga qo‘shiladi; keyingi murojaatda o‘zi bog‘lanadi', async () => {
    await inbox.handleWebhook(webhook('m1'));
    const [row] = await allRequests();
    await requests.attachPhone(row.id, '90 111 22 33');
    const linked = await ds
      .getRepository(CustomerOrderRequest)
      .findOneOrFail({ where: { id: row.id } });
    const person = await ds
      .getRepository(Customer)
      .findOneOrFail({ where: { id: linked.customerId! } });
    expect(person).toMatchObject({
      fullName: 'Dilnoza',
      phoneNumber: '+998901112233',
      source: 'instagram',
    });
    // Murojaat yopildi, odam yana yozdi — yangi murojaat o'sha odam bilan.
    await ds
      .getRepository(CustomerOrderRequest)
      .update({ id: row.id }, { status: 'not_order' });
    await inbox.handleWebhook(webhook('m9'));
    const open = (await allRequests()).find((r) => r.status === 'pending');
    expect(open?.customerId).toBe(person.id);
  });
});
