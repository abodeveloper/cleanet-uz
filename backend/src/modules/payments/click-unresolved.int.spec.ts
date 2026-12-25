import { join } from 'path';
import { DataSource } from 'typeorm';
import { PaymentsService } from './payments.service';
import { AiAssistantLogService } from '../ai-assistant/ai-assistant-log.service';
import { AiAssistantLog } from '../../entities/ai-assistant-log.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import { User } from '../../entities/user.entity';
import {
  OrderLifecycleStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  UserRole,
} from '../../common/enums';

/**
 * TypeORM `take` + `join` birga kelganda saralash ustuni XOSSA nomi bilan
 * (`p.createdAt`) yozilishi shart: `p.created_at` bilan so'rov har safar
 * «Cannot read properties of undefined (reading 'databaseName')» deb yiqiladi.
 * Mock'li testlar buni ko'rmaydi — yakunlanmagan Click to'lovlar ro'yxati va
 * AI jurnali qidiruvi shu sabab umuman ochilmagan edi (2026-12-25).
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  // Har int-testning O'Z bazasi: hammasi `dropSchema` bilan ishlaydi va bitta
  // bazani ulashganda parallel yugurishda bir-birining sxemasini o'chirardi.
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_click_unresolved`,
};

const COMPANY = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';

let ds: DataSource;
let payments: PaymentsService;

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

let seq = 100;
async function clickPayment(
  companyId: string,
  createdAt: string,
  over: Partial<Payment> = {},
): Promise<Payment> {
  const customer = await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId,
      fullName: `Mijoz ${seq}`,
      phoneNumber: `+998911111${seq}`,
    }),
  );
  const order = await ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      companyId,
      orderNumber: seq++,
      customerId: customer.id,
      status: OrderLifecycleStatus.COMPLETED,
      totalAmount: '50000.00',
      paidAmount: '0.00',
    }),
  );
  const saved = await ds.getRepository(Payment).save(
    ds.getRepository(Payment).create({
      companyId,
      orderId: order.id,
      amount: '50000.00',
      paymentMethod: PaymentMethod.CLICK,
      status: PaymentStatus.PENDING,
      type: PaymentType.ORDER,
      externalProvider: 'click',
      externalPrepareId: seq,
      ...over,
    } as Partial<Payment>),
  );
  await ds.query('UPDATE payments SET created_at = $1 WHERE id = $2', [
    createdAt,
    saved.id,
  ]);
  return saved;
}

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
  for (const [id, name] of [
    [COMPANY, 'Toza gilam'],
    [OTHER, 'Boshqa korxona'],
  ]) {
    await ds
      .getRepository(Company)
      .save(ds.getRepository(Company).create({ id, name }));
  }
  // Ro'yxat faqat to'lov ombori va korxonani ishlatadi.
  payments = Object.assign(Object.create(PaymentsService.prototype), {
    paymentRepo: ds.getRepository(Payment),
    tenantService: { requireCompanyId: () => COMPANY },
  }) as PaymentsService;
}, 60000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

describe('Yakunlanmagan Click to‘lovlar ro‘yxati', () => {
  let older: Payment;
  let newer: Payment;
  let foreign: Payment;

  beforeAll(async () => {
    newer = await clickPayment(COMPANY, '2026-12-20T10:00:00Z');
    older = await clickPayment(COMPANY, '2026-12-10T10:00:00Z');
    foreign = await clickPayment(OTHER, '2026-12-15T10:00:00Z');
    // Ro'yxatga kirmaydiganlar: boshlanmagan havola va tushgan to'lov.
    await clickPayment(COMPANY, '2026-12-11T10:00:00Z', {
      externalPrepareId: null,
    });
    await clickPayment(COMPANY, '2026-12-12T10:00:00Z', {
      status: PaymentStatus.COMPLETED,
    });
  });

  it('korxona faqat o‘zinikini ko‘radi, eng eskisi birinchi', async () => {
    const rows = await payments.listUnresolvedClickPayments();
    expect(rows.map((r) => r.paymentId)).toEqual([older.id, newer.id]);
    expect(rows[0]).toMatchObject({
      orderId: older.orderId,
      amount: '50000.00',
      companyId: COMPANY,
    });
    expect(rows[0].orderNumber).not.toBeNull();
    expect(rows[0].customerName).toMatch(/^Mijoz /);
  });

  it('platforma hamma korxonanikini ko‘radi', async () => {
    const rows = await payments.listUnresolvedClickPayments(null);
    expect(rows.map((r) => r.paymentId)).toEqual([
      older.id,
      foreign.id,
      newer.id,
    ]);
  });
});

describe('AI jurnali qidiruvi', () => {
  it('korxona nomi bo‘yicha topadi', async () => {
    const user = await ds.getRepository(User).save(
      ds.getRepository(User).create({
        companyId: COMPANY,
        fullName: 'Rahbar',
        phone: '+998900000001',
        passwordHash: 'x',
        role: UserRole.COMPANY_ADMIN,
      }),
    );
    const logs = ds.getRepository(AiAssistantLog);
    await logs.save(
      logs.create({
        companyId: COMPANY,
        userId: user.id,
        message: 'Bugun nechta buyurtma?',
      } as Partial<AiAssistantLog>),
    );
    const service = new AiAssistantLogService(
      logs,
      ds.getRepository(Company),
      ds.getRepository(User),
      {} as never,
    );
    const found = await service.findPaginated({ search: 'toza' });
    expect(found.data).toHaveLength(1);
    const none = await service.findPaginated({ search: 'yo‘q gap' });
    expect(none.data).toHaveLength(0);
  });
});
