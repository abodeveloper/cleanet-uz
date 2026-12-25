import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { leadStage, leadStageSql } from './lead-pipeline';
import { OrderRequestsService } from './order-requests.service';

/**
 * Murojaat holati: SQL ifodasi kod bilan BIR XIL natija beradi; «Olish» birinchisi yutadi; 3 kun harakatsiz lead yopiladi;
 * AI topgan raqam bazadagi boshqa mijozga mos kelsa tasdiq so'raladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_lead_pipeline`,
};
const COMPANY = '77777777-7777-7777-7777-777777777777';

let ds: DataSource;
let service: OrderRequestsService;
let op1: User;
let op2: User;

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

const repo = () => ds.getRepository(CustomerOrderRequest);
const make = (patch: Partial<CustomerOrderRequest>) =>
  repo().save(
    repo().create({
      companyId: COMPANY,
      source: 'telegram',
      status: 'pending',
      services: [],
      preferredWhen: 'agree',
      newCustomer: false,
      ...patch,
    }),
  );
const authOf = (u: User) =>
  ({ userId: u.id, role: u.role, companyId: COMPANY }) as never;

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
  const users = ds.getRepository(User);
  op1 = await users.save(
    users.create({
      companyId: COMPANY,
      fullName: 'Operator Ali',
      phone: '+998933330101',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  op2 = await users.save(
    users.create({
      companyId: COMPANY,
      fullName: 'Operator Vali',
      phone: '+998933330102',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  service = new OrderRequestsService(
    repo(),
    ds.getRepository(Company),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    users,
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
  await ds.query('DELETE FROM customers');
});

describe('murojaat holati — SQL = kod', () => {
  it('har xil holatlarda bir xil natija', async () => {
    const future = new Date(Date.now() + 3_600_000);
    const fixtures = await Promise.all([
      make({ source: 'instagram' }), // new
      make({ source: 'instagram', customerPhone: '+998901112233' }), // new
      make({ customerPhone: '+998901112234' }), // new (bot)
      make({ source: 'bot_chat', chatId: '555' }), // ai
      make({ customerPhone: '+998901112235', ownerId: op1.id }), // working
      make({ customerPhone: '+998901112236', callbackAt: future }), // later
      make({ status: 'declined' }), // closed
    ]);
    const sql: { id: string; stage: string }[] = await ds.query(
      `SELECT r.id, (${leadStageSql('r')}) AS stage FROM customer_order_requests r`,
    );
    for (const f of fixtures) {
      const row = sql.find((s) => s.id === f.id)!;
      expect(row.stage).toBe(
        leadStage({
          status: f.status,
          callbackAt: f.callbackAt ?? null,
          ownerId: f.ownerId ?? null,
          firstContactAt: f.firstContactAt ?? null,
          source: f.source,
          hasAiReply: false,
        }),
      );
    }
    expect(sql.map((r) => r.stage).sort()).toEqual(
      ['new', 'new', 'new', 'ai', 'working', 'later', 'closed'].sort(),
    );
    const counts = await service.stageCounts(COMPANY, null);
    expect(counts).toMatchObject({
      new: 3,
      ai: 1,
      working: 1,
      later: 1,
      closed: 1,
    });
  });
});

describe('mas’ul va avtomatik yopish', () => {
  it('«Olish» — birinchisi yutadi, operator boshqanikini ololmaydi', async () => {
    const r = await make({ customerPhone: '+998901112240' });
    await service.claimLead(r.id, authOf(op1), false);
    await expect(service.claimLead(r.id, authOf(op2), false)).rejects.toThrow();
    const fresh = await repo().findOneOrFail({ where: { id: r.id } });
    expect(fresh.ownerId).toBe(op1.id);
    const view = await service.findOne(r.id);
    expect(view.stage).toBe('working');
    expect(view.owner).toEqual({
      id: op1.id,
      fullName: 'Operator Ali',
      avatarUrl: null,
    });
  });

  it('3 kun harakatsiz — «javob bermadi», kelajakdagi qayta qo‘ng‘iroq — yo‘q', async () => {
    const old = await make({ customerPhone: '+998901112241' });
    const later = await make({
      customerPhone: '+998901112242',
      callbackAt: new Date(Date.now() + 86_400_000),
    });
    const fresh = await make({ customerPhone: '+998901112243' });
    await ds.query(
      `UPDATE customer_order_requests SET created_at = now() - interval '4 days',
              updated_at = now() - interval '4 days' WHERE id = ANY($1)`,
      [[old.id, later.id]],
    );
    const closed = await service.autoCloseStale();
    expect(closed).toBe(1);
    const statuses = await repo().find({ select: ['id', 'status'] });
    const by = (id: string) => statuses.find((s) => s.id === id)?.status;
    expect(by(old.id)).toBe('unreachable');
    expect(by(later.id)).toBe('pending');
    expect(by(fresh.id)).toBe('pending');
  });

  it('AI topgan raqam bazadagi mijozga mos — tasdiq so‘raladi; «yo‘q» bog‘lanishni oladi', async () => {
    const person = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Eski mijoz',
        phoneNumber: '+998935221776',
      }),
    );
    const r = await make({ source: 'instagram', customerName: 'Abbos' });
    await service.attachPhoneFor(COMPANY, r.id, '+998935221776', {
      checkMatch: true,
    });
    let view = await service.findOne(r.id);
    expect(view.customerMatchCheck).toBe(true);
    expect(view.customer.id).toBe(person.id);
    view = await service.confirmMatch(r.id, false, op1.id);
    expect(view.customerMatchCheck).toBe(false);
    expect(view.customer.id).toBeNull();
    // Mijoz yozgan raqam operatorda qoladi — ichki izohda.
    const notes: { text: string }[] = await ds.query(
      'SELECT text FROM order_request_notes WHERE request_id = $1',
      [r.id],
    );
    expect(notes[0].text).toContain('+998935221776');
  });

  it('raqam tuzatildi (murojaat ochgan buyurtmasiz odam) — aksiya roziligi tozalanadi', async () => {
    const r = await make({
      source: 'instagram',
      customerName: 'Raqam tuzatuvchi',
    });
    const { customerId } = await service.attachPhoneFor(
      COMPANY,
      r.id,
      '+998901234501',
    );
    await ds.getRepository(Customer).update(customerId, {
      promoSmsConsentAt: new Date(),
      promoSmsConsentSource: 'bot',
    });
    const again = await service.attachPhoneFor(COMPANY, r.id, '+998901234502');
    expect(again.customerId).toBe(customerId);
    const c = await ds
      .getRepository(Customer)
      .findOneByOrFail({ id: customerId });
    expect(c.phoneNumber).toBe('+998901234502');
    expect(c.promoSmsConsentAt).toBeNull();
    expect(c.promoSmsConsentSource).toBeNull();
  });
});
