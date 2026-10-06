import { join } from 'path';
import { DataSource } from 'typeorm';
import { BadRequestException } from '@nestjs/common';
import { PeriodLockService } from './period-lock.service';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { Company } from '../../entities/company.entity';

/**
 * PeriodLockService — yopilgan kassa kuniga orqadan yozuvni bloklaydi.
 * Alohida test bazasi (Postgres kerak).
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  // Har int-testning O'Z bazasi: hammasi `dropSchema` bilan ishlaydi va bitta
  // bazani ulashganda parallel yugurishda bir-birining sxemasini o'chirardi.
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_period_lock`,
};

const COMPANY = '11111111-1111-1111-1111-111111111111';

let ds: DataSource;
let lock: PeriodLockService;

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
  if (exists.length === 0) await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
}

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

  const tenantStub = { requireCompanyId: () => COMPANY } as any;
  lock = new PeriodLockService(ds.getRepository(CashCloseRecord), tenantStub);

  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Test' }));

  // 2026-07-20 — yopilgan; 2026-07-21 — sanash saqlangan lekin yopilmagan.
  await ds.getRepository(CashCloseRecord).save([
    ds.getRepository(CashCloseRecord).create({
      companyId: COMPANY,
      businessDate: '2026-07-20',
      countedCash: '100.00',
      closedAt: new Date(),
    }),
    ds.getRepository(CashCloseRecord).create({
      companyId: COMPANY,
      businessDate: '2026-07-21',
      countedCash: '100.00',
      closedAt: null,
    }),
  ]);
}, 60000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

describe('PeriodLockService', () => {
  it('yopilgan kunga (UTC+5) yozuvni bloklaydi', async () => {
    // 2026-07-20T10:00Z + 5soat = 2026-07-20 biznes kuni (yopilgan).
    await expect(
      lock.assertOpen(new Date('2026-07-20T10:00:00Z'), 'chiqim'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('yopilmagan (sanash saqlangan) kunga ruxsat beradi', async () => {
    await expect(
      lock.assertOpen(new Date('2026-07-21T10:00:00Z'), 'chiqim'),
    ).resolves.toBeUndefined();
  });

  it('yozuvsiz kunga ruxsat beradi', async () => {
    await expect(
      lock.assertOpen(new Date('2026-07-25T10:00:00Z'), 'chiqim'),
    ).resolves.toBeUndefined();
  });

  it('UTC+5 chegara: 2026-07-20T20:00Z aslida 21-kun (ochiq)', async () => {
    // 20:00Z + 5soat = 2026-07-21 01:00 → biznes kuni 07-21 (yopilmagan).
    await expect(
      lock.assertOpen(new Date('2026-07-20T20:00:00Z'), 'chiqim'),
    ).resolves.toBeUndefined();
  });
});
