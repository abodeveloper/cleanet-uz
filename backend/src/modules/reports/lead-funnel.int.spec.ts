import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { User } from '../../entities/user.entity';
import { ReportsService } from './reports.service';

/**
 * Murojaatlar voronkasi — haqiqiy baza: manba bo'yicha sonlar, «soxta»
 * sanalmaydi, operator qo'ng'irog'i javob tezligiga kirmaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_lead_funnel`,
};
const COMPANY = '66666666-6666-6666-6666-666666666666';
let ds: DataSource;
let service: ReportsService;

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
  if (exists.length === 0)
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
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
      phone: '+998933330002',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  const person = await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId: COMPANY,
      fullName: 'F',
      phoneNumber: '+998900009999',
    }),
  );
  await ds.query(
    `INSERT INTO customer_order_requests
       (company_id, customer_id, source, status, first_contact_at,
        first_contact_by_id, created_at, decline_reason)
     VALUES
       ($1, $2, 'missed_call', 'declined', now(), $3, now() - interval '30 minutes', 'price'),
       ($1, $2, 'telegram', 'converted', now(), $3, now() - interval '10 minutes', NULL),
       ($1, $2, 'call', 'pending', now(), $3, now(), NULL),
       ($1, $2, 'telegram', 'fake', NULL, NULL, now(), NULL)`,
    [COMPANY, person.id, op.id],
  );
  // Operator «Do'konga keldi» deb yozgan murojaat — o'z qatorida.
  await ds.query(
    `INSERT INTO customer_order_requests (company_id, customer_id, source, channel, status)
     VALUES ($1, $2, 'call', 'walk_in', 'declined')`,
    [COMPANY, person.id],
  );
  service = Object.assign(Object.create(ReportsService.prototype), {
    customerRepo: ds.getRepository(Customer),
    tenantService: { requireCompanyId: () => COMPANY },
  }) as ReportsService;
});

afterAll(async () => {
  await ds?.destroy();
});

it('voronka: manba bo‘yicha sonlar, soxta yo‘q, javob tezligi faqat kiruvchida', async () => {
  const res = await service.getLeadFunnel({});
  const by = Object.fromEntries(res.sources.map((s) => [s.source, s]));
  expect(by.telegram.total).toBe(1);
  expect(by.telegram.converted).toBe(1);
  expect(by.missed_call.lost).toBe(1);
  expect(by.call.open).toBe(1);
  expect(by.call.total).toBe(1);
  expect(by.walk_in.total).toBe(1);
  expect(by.call.medianFirstContactMin).toBeNull();
  expect(by.missed_call.medianFirstContactMin).toBeGreaterThanOrEqual(29);
  expect(res.declineReasons).toEqual([{ reason: 'price', count: 1 }]);
  expect(res.operators[0]).toMatchObject({
    name: 'Operator Ali',
    contacted: 3,
    converted: 1,
  });
  // 3 ta + «Do'konga keldi» qatori (soxta sanalmaydi).
  expect(res.newPeople.total).toBe(4);
});
