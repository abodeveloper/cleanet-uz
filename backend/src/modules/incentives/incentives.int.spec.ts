import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { Company } from '../../entities/company.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';
import { IncentiveAward } from '../../entities/incentive-award.entity';
import { IncentiveDay } from '../../entities/incentive-day.entity';
import { IncentiveRule } from '../../entities/incentive-rule.entity';
import { IncentiveRuleVersion } from '../../entities/incentive-rule-version.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Payment } from '../../entities/payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { User } from '../../entities/user.entity';
import { LedgerService } from '../ledger/ledger.service';
import { MoneyPlaceResolver } from '../ledger/money-place-resolver.service';
import { IncentivesService } from './incentives.service';

/**
 * Rag'bat haqiqiy bazada: kun chegarasi, ulush, sifatsiz ish, ikki marta
 * hisoblash, bekor qilish va ikki sahifadan bir vaqtda bekor qilish
 * (2026-12-23 dagi sinovda topilgan holatlar).
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_incentives`,
};
const COMPANY = '78787878-7878-4878-8878-787878787878';
const DAY = 24 * 60 * 60 * 1000;
const key = (back: number) =>
  businessDayKeyOf(new Date(Date.now() - back * DAY));
const Y = key(1);

let ds: DataSource;
let service: IncentivesService;
let admin: AuthUser;
let a: string;
let b: string;
let items: string[];
let orderId: string;

const createDto = (over: object = {}) =>
  ({
    name: 'Kunlik yuvish',
    metric: 'washed_area',
    scope: 'team',
    period: 'day',
    rewardKind: 'per_unit',
    tiers: [
      { threshold: 50, reward: 200 },
      { threshold: 100, reward: 400 },
    ],
    minMeasure: 20,
    effectiveFrom: 'now',
    ...over,
  }) as never;

const wash = (
  item: number,
  worker: string,
  at: string,
  share = 1,
  status = 'counted',
) =>
  ds.query(
    `INSERT INTO order_item_work_logs
       (company_id, order_item_id, order_id, worker_id, role, share, status, completed_at)
     VALUES ($1, $2, $3, $4, 'washer', $5, $6, $7)`,
    [COMPANY, items[item], orderId, worker, share, status, `${at}+05:00`],
  );
const payable = async () =>
  Number(
    (
      await ds.query(
        `SELECT COALESCE(SUM(credit - debit), 0) AS s FROM ledger_entries
          WHERE company_id = $1 AND account = 'employee_payable'`,
        [COMPANY],
      )
    )[0].s,
  );
const awardOf = (workerId: string) =>
  ds
    .getRepository(IncentiveAward)
    .findOneByOrFail({ companyId: COMPANY, workerId, dayKey: Y });

beforeAll(async () => {
  const root = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await root.initialize();
  const exists = await root.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (!exists.length) await root.query(`CREATE DATABASE "${DB.database}"`);
  await root.destroy();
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
  const user = async (n: number, role: string) =>
    (
      await ds.query(
        `INSERT INTO users (company_id, full_name, phone, password_hash, role)
         VALUES ($1, $2, $3, 'x', $4) RETURNING id`,
        [COMPANY, `Xodim ${n}`, `+99890000030${n}`, role],
      )
    )[0].id as string;
  admin = {
    userId: await user(1, 'company_admin'),
    role: UserRole.COMPANY_ADMIN,
  } as AuthUser;
  a = await user(2, 'washer');
  b = await user(3, 'washer');
  const [customer] = await ds.query(
    `INSERT INTO customers (company_id, full_name, phone_number)
     VALUES ($1, 'Mijoz', '+998900000399') RETURNING id`,
    [COMPANY],
  );
  const [carpet] = await ds.query(
    `INSERT INTO services (company_id, name, unit_type, price_per_unit)
     VALUES ($1, 'Gilam', 'sq_meter', 10000) RETURNING id`,
    [COMPANY],
  );
  orderId = (
    await ds.query(
      `INSERT INTO orders (company_id, customer_id, order_number, total_amount)
       VALUES ($1, $2, 1, 0) RETURNING id`,
      [COMPANY, customer.id],
    )
  )[0].id;
  items = [];
  for (let i = 0; i < 6; i += 1) {
    const [row] = await ds.query(
      `INSERT INTO order_items (company_id, order_id, service_id, quantity, area, short_id)
       VALUES ($1, $2, $3, 1, 40, $4) RETURNING id`,
      [COMPANY, orderId, carpet.id, `R${i}`],
    );
    items.push(row.id);
  }

  const tenant = { requireCompanyId: () => COMPANY } as never;
  const ledger = new LedgerService(
    ds.getRepository(LedgerEntry),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds.getRepository(EmployeePayment),
    ds.getRepository(PayrollAdjustment),
    tenant,
    ds,
    new MoneyPlaceResolver(),
  );
  service = new IncentivesService(
    ds.getRepository(IncentiveRule),
    ds.getRepository(IncentiveRuleVersion),
    ds.getRepository(IncentiveDay),
    ds.getRepository(IncentiveAward),
    ds.getRepository(User),
    ds.getRepository(NotificationReminder),
    ds,
    tenant,
    { deliver: () => Promise.resolve() } as never,
    {
      actorById: () => Promise.resolve({ name: 'Rahbar', role: 'x' }),
      byActingRoles: () => Promise.resolve([]),
    } as never,
    ledger,
  );
}, 120000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

describe('kunlik jamoa qoidasi', () => {
  it('kun Toshkent yarim tunida bo‘linadi, ulush va sifatsiz ish hisobga olinadi', async () => {
    const rule = await service.createRule(createDto(), admin);
    await ds
      .getRepository(IncentiveRuleVersion)
      .update({ ruleId: rule!.id }, { effectiveFrom: Y });

    await wash(0, a, `${Y} 00:00:00`); // kunning birinchi soniyasi
    await wash(1, a, `${Y} 23:59:59`, 0.5); // oxirgisi, yarim ulush
    await wash(1, b, `${Y} 12:00:00`, 0.5);
    await wash(2, b, `${Y} 12:00:00`);
    await wash(3, b, `${key(2)} 23:59:59`); // oldingi kun
    await wash(4, b, `${key(0)} 00:00:00`); // keyingi kun
    await wash(5, b, `${Y} 12:00:00`, 1, 'returned'); // sifatsiz

    expect(await service.evaluateDue()).toBe(1);
    // a: 40 + 20 = 60, b: 20 + 40 = 60 → jami 120, 400 so'mlik pog'ona.
    expect(Number((await awardOf(a)).amount)).toBe(24_000);
    expect(Number((await awardOf(b)).amount)).toBe(24_000);
    expect(await payable()).toBe(48_000);
  });

  it('qayta hisoblash pulni ikkinchi marta yozmaydi', async () => {
    expect(await service.evaluateDue()).toBe(0);
    expect(await payable()).toBe(48_000);
  });

  it('bekor qilingan rag‘bat puli qaytadi va qayta yozilmaydi', async () => {
    const award = await awardOf(a);
    await service.cancelAward(award.id, 'xato hisob', admin);
    await expect(service.cancelAward(award.id, 'yana', admin)).rejects.toThrow(
      /allaqachon/,
    );
    expect(await service.evaluateDue()).toBe(0);
    expect(await payable()).toBe(24_000);
  });

  it('hisobdan va qoidadan bir vaqtda bekor qilinsa — baza yiqilmaydi', async () => {
    const award = await awardOf(b);
    let locked!: () => void;
    const ready = new Promise<void>((r) => (locked = r));
    // `PayrollService.cancelAdjustment` tartibi: mukofot yozuvi → rag'bat.
    const fromAccount = ds.transaction(async (m) => {
      await m.findOneOrFail(PayrollAdjustment, {
        where: { incentiveAwardId: award.id },
        lock: { mode: 'pessimistic_write' },
      });
      locked();
      await new Promise((r) => setTimeout(r, 200));
      await m.update(
        IncentiveAward,
        { id: award.id },
        { status: 'cancelled' as never },
      );
    });
    await ready;
    const fromRule = service.cancelAward(award.id, 'qoidadan', admin);
    await expect(fromRule).rejects.toThrow(/allaqachon bekor qilingan/);
    await expect(fromAccount).resolves.toBeUndefined();
  });

  it('hali boshlanmagan qoida arxivlanmaydi — o‘chiriladi', async () => {
    const rule = await service.createRule(
      createDto({ metric: 'packed_area', effectiveFrom: key(-3) }),
      admin,
    );
    await expect(service.archiveRule(rule!.id, true)).rejects.toThrow(
      /hali boshlanmagan/,
    );
    await expect(service.deleteRule(rule!.id)).resolves.toEqual({
      success: true,
    });
  });
});

describe('arxivdan «ertadan» tiklash', () => {
  it('bugun hisoblanmaydi — xodimga ham va’da ko‘rinmaydi, ertadan yana ishlaydi', async () => {
    const rule = await ds
      .getRepository(IncentiveRule)
      .findOneByOrFail({ companyId: COMPANY, metric: 'washed_area' as never });
    await service.archiveRule(rule.id, true);
    await ds
      .getRepository(IncentiveRule)
      .update({ id: rule.id }, { archivedAt: new Date(Date.now() - DAY) });

    const view = await service.archiveRule(rule.id, false, 'tomorrow', admin);
    expect(view!.archivedAt).toBeNull();
    expect(view!.current?.active).toBe(false);
    expect(view!.upcoming.map((v) => [v.effectiveFrom, v.active])).toEqual([
      [key(-1), true],
    ]);

    const washer = { userId: a, role: UserRole.WASHER } as AuthUser;
    expect(await service.progress(washer)).toEqual([]);
    // Ertangi kun tugagach — kun odatdagidek hisoblanadi.
    await wash(0, a, `${key(-1)} 10:00:00`);
    await wash(2, a, `${key(-1)} 10:00:00`);
    await service.evaluateDue(new Date(Date.now() + 2 * DAY));
    const day = (back: number) =>
      ds
        .getRepository(IncentiveDay)
        .findOneByOrFail({ ruleId: rule.id, dayKey: key(back) });
    expect((await day(0)).status).toBe('skipped');
    expect((await day(-1)).status).toBe('evaluated');
    expect(Number((await day(-1)).pool)).toBe(80 * 200);
  });
});
