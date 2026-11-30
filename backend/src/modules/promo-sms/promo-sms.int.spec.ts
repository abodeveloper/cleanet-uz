import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { canReceivePromoSms } from '../sms/promo-sms-rules';
import { promoSmsRecipientSql } from './promo-sms-rules';

/** SQL qoidasi (`promoSmsRecipientSql`) TS qoidasi (`canReceivePromoSms`) bilan BIR XIL. */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_promo_sms`,
};
const COMPANY = '77777777-1111-4777-8777-777777777777';
let ds: DataSource;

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
});

afterAll(async () => {
  await ds?.destroy();
});

it('SQL va TS bir xil mijozlarni tanlaydi', async () => {
  const repo = ds.getRepository(Customer);
  const now = new Date();
  const rows = [
    { phoneNumber: '+998901110001', promoSmsConsentAt: now, smsOptOut: false },
    { phoneNumber: '+998901110002', promoSmsConsentAt: null, smsOptOut: false },
    { phoneNumber: '+998901110003', promoSmsConsentAt: now, smsOptOut: true },
    { phoneNumber: '+79001234567', promoSmsConsentAt: now, smsOptOut: false },
    {
      phoneNumber: '998 90 111 00 05',
      promoSmsConsentAt: now,
      smsOptOut: false,
    },
    {
      phoneNumber: '+998901110006',
      promoSmsConsentAt: now,
      smsOptOut: false,
      isActive: false,
    },
    {
      phoneNumber: '+998901110007',
      promoSmsConsentAt: now,
      smsOptOut: false,
      isBlacklisted: true,
    },
  ];
  for (const [i, r] of rows.entries()) {
    await repo.save(
      repo.create({ companyId: COMPANY, fullName: `M${i}`, ...r }),
    );
  }
  const sql = (await ds.query(
    `SELECT c.phone_number FROM customers c WHERE c.company_id = $1 AND ${promoSmsRecipientSql('c')} ORDER BY 1`,
    [COMPANY],
  )) as { phone_number: string }[];
  const ts = rows
    .filter((r) => canReceivePromoSms(r))
    .map((r) => r.phoneNumber)
    .sort();
  expect(sql.map((r) => r.phone_number)).toEqual(ts);
  expect(ts).toHaveLength(2);
});
