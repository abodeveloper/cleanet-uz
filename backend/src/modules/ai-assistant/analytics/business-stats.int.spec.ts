import { join } from 'path';
import { DataSource } from 'typeorm';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { businessDayEdge } from '../../../common/utils/date-range.util';
import { BusinessDayStat } from '../../../entities/business-day-stat.entity';
import { Company } from '../../../entities/company.entity';
import {
  ExpenseCategory,
  ExpenseStatus,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
} from '../../../common/enums/index';
import { Customer } from '../../../entities/customer.entity';
import { Order } from '../../../entities/order.entity';
import { Expense } from '../../../entities/expense.entity';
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

it('money written later with a past date is counted at once, a removed one too', async () => {
  const today = businessDateKey(new Date());
  const day = shiftDay(today, -2);
  const stats = ds.getRepository(BusinessDayStat);
  const expenses = ds.getRepository(Expense);
  const spent = async () =>
    (await service.range(COMPANY, shiftDay(today, -5), today)).find(
      (d) => d.day === day,
    )?.expenses;

  await service.nightly();
  expect(await spent()).toBe(0);

  // Ish haqi varaqasi: bugun yoziladi, sanasi — o'tgan kunning oxirgi lahzasi.
  const salary = await expenses.save(
    expenses.create({
      companyId: COMPANY,
      amount: '2877280.00',
      category: ExpenseCategory.SALARY,
      status: ExpenseStatus.APPROVED,
      spentAt: businessDayEdge(day, 'end') as Date,
    }),
  );
  expect(await spent()).toBe(2877280);
  // Saqlangan nusxa hali eski — javob unga tayanmaydi.
  expect(
    Number((await stats.findOneByOrFail({ companyId: COMPANY, day })).expenses),
  ).toBe(0);

  await service.nightly();
  await expenses.delete(salary.id);
  expect(await spent()).toBe(0);
});

it('moving the ready-by date later does not turn a late order into an on-time one', async () => {
  const today = businessDateKey(new Date());
  const customer = await ds
    .getRepository(Customer)
    .save({ companyId: COMPANY, fullName: 'Mijoz', phoneNumber: '+998900000001' });
  const now = Date.now();
  const at = (hours: number) => new Date(now + hours * 3_600_000);
  const order = (orderNumber: number, extra: Partial<Order>) =>
    ds.getRepository(Order).save({
      companyId: COMPANY,
      customerId: customer.id,
      orderNumber,
      fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
      status: OrderLifecycleStatus.COMPLETED,
      readyAt: at(-1),
      completedAt: new Date(now - 1000),
      ...extra,
    } as Order);
  // Muddat kecha edi, ertaga deb ko'chirildi, bugun tayyor bo'ldi — kechikkan.
  await order(1, { promisedAt: at(24), originalPromisedAt: at(-24) });
  await order(2, { promisedAt: at(24) });

  const day = (await service.range(COMPANY, today, today)).at(-1)!;
  expect(day.promisedCompleted).toBe(2);
  expect(day.onTimeCompleted).toBe(1);
});
