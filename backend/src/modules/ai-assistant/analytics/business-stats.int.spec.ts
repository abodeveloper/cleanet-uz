import { join } from 'path';
import { DataSource } from 'typeorm';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { cashDifference } from '../../../common/utils/cash-difference.query';
import { businessDayEdge } from '../../../common/utils/date-range.util';
import { visitPunctuality } from '../../../common/utils/visit-punctuality.query';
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
import { OrderItem } from '../../../entities/order-item.entity';
import { Service } from '../../../entities/service.entity';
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

describe('on time is counted by the DEADLINE day, the same rule as «Tsex → Tahlil»', () => {
  const HOUR = 3_600_000;
  const now = Date.now();
  const at = (hours: number) => new Date(now + hours * HOUR);
  let number = 100;
  /** Bitta buyumli buyurtma; `item` — buyum holati. */
  const order = async (
    extra: Partial<Order>,
    item = OrderLifecycleStatus.COMPLETED,
  ) => {
    const customer =
      (await ds
        .getRepository(Customer)
        .findOneBy({ phoneNumber: '+998900000001' })) ??
      (await ds.getRepository(Customer).save({
        companyId: COMPANY,
        fullName: 'Mijoz',
        phoneNumber: '+998900000001',
      }));
    const saved = await ds.getRepository(Order).save({
      companyId: COMPANY,
      customerId: customer.id,
      orderNumber: ++number,
      fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
      status: OrderLifecycleStatus.COMPLETED,
      ...extra,
    } as Order);
    const service =
      (await ds.getRepository(Service).findOneBy({ companyId: COMPANY })) ??
      (await ds.getRepository(Service).save({
        companyId: COMPANY,
        name: 'Gilam',
        pricePerUnit: '1',
        unitType: 'sq_meter',
      } as never));
    await ds.getRepository(OrderItem).save({
      companyId: COMPANY,
      orderId: saved.id,
      serviceId: (service as Service).id,
      quantity: 1,
      shortId: `${number}-1`,
      itemStatus: item,
    } as never);
  };
  const days = async (back = 4) => {
    const today = businessDateKey(new Date());
    const rows = await service.range(COMPANY, shiftDay(today, -back), today);
    return {
      due: rows.reduce((s, d) => s + d.promisedCompleted, 0),
      onTime: rows.reduce((s, d) => s + d.onTimeCompleted, 0),
    };
  };

  it('an unfinished late order counts, a deadline still ahead does not', async () => {
    await order({ promisedAt: at(-30), readyAt: at(-40), completedAt: at(-1) });
    // Hali tayyor emas: yopilganlar bo'yicha sanaganda umuman ko'rinmasdi.
    await order(
      { promisedAt: at(-30), status: OrderLifecycleStatus.WASHING },
      OrderLifecycleStatus.WASHING,
    );
    // Muddat kelmagan, tsexga yetib kelmagan, bekor qilingan — kirmaydi.
    await order({ promisedAt: at(30), readyAt: at(-1), completedAt: at(-1) });
    await order(
      { promisedAt: at(-30), status: OrderLifecycleStatus.PENDING },
      OrderLifecycleStatus.PENDING,
    );
    await order(
      { promisedAt: at(-30), status: OrderLifecycleStatus.CANCELLED },
      OrderLifecycleStatus.CANCELLED,
    );
    expect(await days()).toEqual({ due: 2, onTime: 1 });
  });

  it('moving the ready-by date later does not turn a late order into an on-time one', async () => {
    const before = await days();
    await order({
      promisedAt: at(24),
      originalPromisedAt: at(-24),
      readyAt: at(-1),
      completedAt: at(-1),
    });
    expect(await days()).toEqual({
      due: before.due + 1,
      onTime: before.onTime,
    });
  });
});

it('an unfinished period is compared with the same part of the previous one', async () => {
  const today = businessDateKey(new Date());
  const now = Date.now();
  const DAY = 86_400_000;
  const expenses = ds.getRepository(Expense);
  const spend = (amount: number, spentAt: Date) =>
    expenses.save(
      expenses.create({
        companyId: COMPANY,
        amount: String(amount),
        category: ExpenseCategory.OTHER,
        status: ExpenseStatus.APPROVED,
        spentAt,
      }),
    );
  const sum = (rows: { expenses: number }[]) =>
    rows.reduce((s, d) => s + d.expenses, 0);
  const from = shiftDay(today, -6);
  // O'tgan davrning oxirgi kuni: bittasi shu soatdan oldin, bittasi keyin.
  const base = await service.period(COMPANY, from, today);
  await spend(100, new Date(now - 7 * DAY - 1000));
  const edge = businessDayEdge(shiftDay(today, -7), 'end') as Date;
  await spend(900, edge);
  const p = await service.period(COMPANY, from, today);
  expect(p.previous).toMatchObject({
    from: shiftDay(today, -13),
    to: shiftDay(today, -7),
  });
  expect(sum(p.previous.compared) - sum(base.previous.compared)).toBe(100);
  // Grafikdagi punktir to'liq kunni chizadi.
  expect(sum(p.previous.days) - sum(base.previous.days)).toBe(1000);

  // Haftaning o'rtasi: kelgusi kunlar uchun oldingi davr ham kesiladi.
  const week = await service.period(
    COMPANY,
    shiftDay(today, -1),
    shiftDay(today, 5),
  );
  expect(week.previous.to).toBe(shiftDay(today, -7));
  expect(week.days).toHaveLength(2);
  expect(week.previous.compared).toHaveLength(2);

  // Tugagan davr to'liq solishtiriladi.
  const done = await service.period(
    COMPANY,
    shiftDay(today, -13),
    shiftDay(today, -7),
  );
  expect(done.previous.compared).toBe(done.previous.days);
});

it('visits belong to the hour they were due: one not made yet is late, a future one is not counted', async () => {
  const now = Date.now();
  const at = (hours: number) => new Date(now + hours * 3_600_000);
  const range = { from: at(-20), to: at(20) };
  const before = await visitPunctuality(ds, COMPANY, range);
  const customer = await ds
    .getRepository(Customer)
    .findOneByOrFail({ companyId: COMPANY });
  let number = 900;
  const order = (extra: Partial<Order>) =>
    ds.getRepository(Order).save({
      companyId: COMPANY,
      customerId: customer.id,
      orderNumber: ++number,
      fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
      status: OrderLifecycleStatus.PENDING,
      ...extra,
    } as Order);
  // Vaqtida olib kelingan va oynadan keyin yetkazilgan.
  await order({
    pickupScheduledAt: at(-10),
    pickupWindowEnd: at(-8),
    pickupInVanAt: at(-9),
    deliveryScheduledAt: at(-5),
    deliveryWindowEnd: at(-4),
    deliveredAt: at(-3),
  });
  // Oyna oxiri yo'q: aniq vaqtga yarim soat muhlat. Hali borilmagan — kechikkan.
  await order({ pickupScheduledAt: at(-6), pickupInVanAt: at(-5.75) });
  await order({ pickupScheduledAt: at(-6) });
  // Kelgusi, bekor qilingan va joyida yuvish kirmaydi.
  await order({ pickupScheduledAt: at(5), pickupWindowEnd: at(6) });
  await order({
    pickupScheduledAt: at(-6),
    status: OrderLifecycleStatus.CANCELLED,
  });
  await order({
    pickupScheduledAt: at(-6),
    fulfillmentMode: OrderFulfillmentMode.ON_SITE,
  });
  const after = await visitPunctuality(ds, COMPANY, range);
  expect(after.visits - before.visits).toBe(4);
  expect(after.onTime - before.onTime).toBe(2);
  expect(after.late - before.late).toBe(2);
});

it('cash difference is net: a reopened day cancels itself out', async () => {
  const range = {
    from: new Date(Date.now() - 3_600_000),
    to: new Date(Date.now() + 3_600_000),
  };
  const entry = (debit: number, credit: number) =>
    ds.query(
      `INSERT INTO ledger_entries (company_id, transaction_id, account, debit, credit, entry_type, ref_type, occurred_at)
       VALUES ($1, uuid_generate_v4(), 'cash_over_short', $2, $3, 'cash_difference', 'cash_close', now())`,
      [COMPANY, debit, credit],
    );
  expect(await cashDifference(ds, COMPANY, range)).toBe(0);
  await entry(150000, 0);
  await entry(0, 150000);
  await entry(40000, 0);
  expect(await cashDifference(ds, COMPANY, range)).toBe(40000);
});
