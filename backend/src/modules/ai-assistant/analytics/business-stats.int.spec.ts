import { join } from 'path';
import { DataSource } from 'typeorm';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { BusinessDayStat } from '../../../entities/business-day-stat.entity';
import { Company } from '../../../entities/company.entity';
import { shiftDay } from './business-stats-rules';
import { BusinessStatsService, RECOMPUTE_DAYS } from './business-stats.service';

/**
 * Kunlik ko'rsatkich o'tgan kunda ham yangilanadi (2026-12-07): kechikib
 * tasdiqlangan chiqim, keyin bekor qilingan buyurtma — «Tahlil» «Hisobotlar»
 * dan ajrab qolmasin.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_biz_stats`,
};
const COMPANY = '99999999-9999-9999-9999-999999999990';
let ds: DataSource;
let service: BusinessStatsService;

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
    entities: [join(__dirname, '../../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds.getRepository(Company).save({ id: COMPANY, name: 'Sinov' });
  service = new BusinessStatsService(ds.getRepository(BusinessDayStat));
});

afterAll(async () => {
  await ds?.destroy();
});

it('nightly recompute fixes a stale day inside the window, not beyond it', async () => {
  const today = businessDateKey(new Date());
  const inside = shiftDay(today, -20);
  const outside = shiftDay(today, -(RECOMPUTE_DAYS + 5));
  const repo = ds.getRepository(BusinessDayStat);
  // Eskirgan qatorlar: haqiqatda o'sha kunlarda buyurtma ham, chiqim ham yo'q.
  for (const day of [inside, outside]) {
    await repo.save(
      repo.create({
        companyId: COMPANY,
        day,
        ordersCreated: 99,
        expenses: '5000',
      } as never),
    );
  }

  await service.nightly();
  const after = async (day: string) =>
    (await repo.findOneByOrFail({ companyId: COMPANY, day })).ordersCreated;
  expect(await after(inside)).toBe(0);
  expect(await after(outside)).toBe(99);

  await service.weekly();
  expect(await after(outside)).toBe(0);
});
