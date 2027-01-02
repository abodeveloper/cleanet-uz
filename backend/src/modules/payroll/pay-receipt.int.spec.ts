import { join } from 'path';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import {
  LedgerAccount,
  LedgerEntryType,
  LedgerRefType,
  MoneyPlaceKind,
  PayrollPaymentType,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { Company } from '../../entities/company.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { Payment } from '../../entities/payment.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { EmployeePayReceipt } from '../../entities/employee-pay-receipt.entity';
import { EmployeePayReceipts1801300000000 } from '../../migrations/1801300000000-EmployeePayReceipts';
import { User } from '../../entities/user.entity';
import { LedgerService } from '../ledger/ledger.service';
import { MoneyPlaceResolver } from '../ledger/money-place-resolver.service';
import { PayrollService } from './payroll.service';
import { PayReceiptService } from './pay-receipt.service';
import { SelfPayoutService } from './self-payout.service';

/**
 * Xodim yozilgan pulni «Oldim» / «Olmadim» deb tasdiqlaydi (payout-payday.md).
 * Haqiqiy baza. Asosiy talab: javob ham, rahbar qarori ham daftarga tegmaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  user: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
};
const DATABASE = `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_pay_receipt`;
const COMPANY = '11111111-1111-4111-8111-111111111111';
const ids = {
  admin: '22222222-2222-4222-8222-222222222221',
  cashier: '22222222-2222-4222-8222-222222222222',
  washer: '22222222-2222-4222-8222-222222222223',
  cashier2: '22222222-2222-4222-8222-222222222224',
};
const actor = (userId: string, role: UserRole) =>
  ({
    userId,
    sub: userId,
    companyId: COMPANY,
    role,
    fullName: role,
  }) as AuthUser;
const admin = actor(ids.admin, UserRole.COMPANY_ADMIN);
const cashier = actor(ids.cashier, UserRole.CASHIER);

let ds: DataSource;
let payroll: PayrollService;
let selfPayouts: SelfPayoutService;
let receipts: PayReceiptService;
let drawer: string;
let company = COMPANY;
const deliver = jest.fn().mockResolvedValue(undefined);

/** Kassadagi boshlang'ich pul — yo'q pulni berib bo'lmaydi. */
const START = 1_000_000;
const fill = async (amount: number) => {
  for (const [account, placeId, debit, credit] of [
    [LedgerAccount.CASH, drawer, amount, 0],
    [LedgerAccount.OPENING_EQUITY, null, 0, amount],
  ] as const) {
    await ds.query(
      `INSERT INTO ledger_entries (company_id, transaction_id, account, place_id, debit, credit, entry_type, ref_type, occurred_at)
       VALUES ($1, $1, $2, $3, $4, $5, $6, $7, now() - interval '3 days')`,
      [
        COMPANY,
        account,
        placeId,
        debit,
        credit,
        LedgerEntryType.ADJUSTMENT,
        LedgerRefType.MANUAL,
      ],
    );
  }
};
/** Boshlang'ich puldan farqi. */
const drawerBalance = async () => {
  const rows = await ds.query<{ s: string }[]>(
    `SELECT COALESCE(SUM(debit - credit), 0) AS s FROM ledger_entries
      WHERE account = 'cash' AND place_id = $1`,
    [drawer],
  );
  return Number(rows[0].s) - START;
};

const pay = (
  workerId: string,
  user: AuthUser,
  extra: Record<string, unknown> = {},
) =>
  payroll.recordPayment(
    {
      workerId,
      amount: 300_000,
      type: PayrollPaymentType.SETTLEMENT,
      ...extra,
    },
    user,
  );
const bonus = (paidInCash: boolean) =>
  payroll.recordAdjustment(
    {
      workerId: ids.washer,
      type: PayrollAdjustmentType.BONUS,
      amount: 100_000,
      note: 'Yaxshi ish',
      paidInCash,
    },
    cashier,
  );
const washer = actor(ids.washer, UserRole.WASHER);
const ledgerState = async () => ({
  rows: await ds.getRepository(LedgerEntry).count(),
  cash: await drawerBalance(),
});
/** Kimga qaysi xabar: `[kalit, oluvchi, summa]`. */
const sent = () =>
  deliver.mock.calls.flatMap(
    (
      c: [
        string,
        { recipientId: string; data: { msg: string; amount: string } }[],
      ],
    ) => c[1].map((n) => [n.data.msg, n.recipientId, Number(n.data.amount)]),
  );
const open = () => receipts.mine(washer);
const payId = async () =>
  (await ds.getRepository(EmployeePayment).findOneByOrFail({})).id;

beforeAll(async () => {
  const pg = new Client({ ...DB, database: 'postgres' });
  await pg.connect();
  const found = await pg.query('SELECT 1 FROM pg_database WHERE datname = $1', [
    DATABASE,
  ]);
  if (!found.rowCount) await pg.query(`CREATE DATABASE "${DATABASE}"`);
  await pg.end();
  ds = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.user,
    password: DB.password,
    database: DATABASE,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds.getRepository(Company).save({ id: COMPANY, name: 'Test' });
  const users = ds.getRepository(User);
  let n = 1;
  for (const [id, role] of [
    [ids.admin, UserRole.COMPANY_ADMIN],
    [ids.cashier, UserRole.CASHIER],
    [ids.washer, UserRole.WASHER],
    [ids.cashier2, UserRole.CASHIER],
  ] as const) {
    await users.save(
      users.create({
        id,
        companyId: COMPANY,
        fullName: role,
        phone: `+99890000000${n++}`,
        passwordHash: 'x',
        role,
      }),
    );
  }
  const tenantService = { requireCompanyId: () => company };
  const resolver = new MoneyPlaceResolver();
  const ledgerService = new LedgerService(
    ds.getRepository(LedgerEntry),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds.getRepository(EmployeePayment),
    ds.getRepository(PayrollAdjustment),
    tenantService as never,
    ds,
    resolver,
  );
  let recipients: unknown;
  const audit = { record: () => Promise.resolve() };
  selfPayouts = new SelfPayoutService(
    ds,
    tenantService as never,
    audit as never,
    { deliver } as never,
    (recipients = {
      byRole: () => Promise.resolve([ids.admin]),
      nameById: () => Promise.resolve('Ikkinchi kassir'),
      actorById: (_: string, id: string) =>
        Promise.resolve({
          name: 'Aziz',
          role: id === ids.admin ? UserRole.COMPANY_ADMIN : UserRole.CASHIER,
        }),
    }) as never,
  );
  receipts = new PayReceiptService(
    ds,
    tenantService as never,
    { deliver } as never,
    recipients as never,
  );
  // Faqat shu yo'lga kerakli qismlar — `payment-source.int.spec.ts` kabi.
  payroll = Object.assign(
    Object.create(PayrollService.prototype) as PayrollService,
    {
      tenantService,
      dataSource: ds,
      userRepo: users,
      ledgerService,
      periodLock: { assertOpen: () => Promise.resolve() },
      reimbursements: { reallocate: () => Promise.resolve() },
      audit,
      lossCases: { findCaseIdForItem: () => Promise.resolve(null) },
      notifyAdjustment: () => Promise.resolve(),
      loadAccountCore: () => Promise.resolve({ view: { balance: 300_000 } }),
      salariedPayoutDue: () => Promise.resolve(null),
      selfPayouts,
      payReceipts: receipts,
    } as object,
  );
  drawer = await ds.transaction((m) =>
    resolver.singleton(m, COMPANY, MoneyPlaceKind.CASH_DRAWER),
  );
}, 120000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

beforeEach(async () => {
  company = COMPANY;
  deliver.mockClear();
  for (const table of [
    'employee_pay_receipts',
    'self_payout_requests',
    'payroll_adjustments',
    'employee_payments',
    'expenses',
    'ledger_entries',
    'cash_close_records',
  ]) {
    await ds.query(`DELETE FROM ${table}`);
  }
  await fill(START);
  await ds.getRepository(User).update(ids.cashier, {
    role: UserRole.CASHIER,
    isActive: true,
  });
});

describe('pul yozilganda xodimga savol boradi', () => {
  it('maosh: bitta xabar, pul avvalgidek chiqadi', async () => {
    await pay(ids.washer, cashier);
    expect(sent()).toEqual([['pay_given', ids.washer, 300_000]]);
    expect(await open()).toMatchObject([
      { amount: 300_000, state: 'waiting', giverName: 'cashier' },
    ]);
    expect(await drawerBalance()).toBe(-300_000);
  });

  it('maosh + avansga bo‘lingan to‘lov — bitta savol, to‘liq summa', async () => {
    const due = jest
      .spyOn(payroll as never, 'salariedPayoutDue' as never)
      .mockResolvedValueOnce({ final: false, due: 200_000 } as never);
    await pay(ids.washer, cashier);
    due.mockRestore();
    expect(await ds.getRepository(EmployeePayment).count()).toBe(2);
    expect(await open()).toMatchObject([{ amount: 300_000 }]);
  });

  it('naqd mukofot — savol, hisobga yozilgan mukofot — savolsiz', async () => {
    await bonus(false);
    expect(await open()).toEqual([]);
    await bonus(true);
    expect(await open()).toMatchObject([{ amount: 100_000, isBonus: true }]);
    expect(sent()).toEqual([['pay_given_bonus', ids.washer, 100_000]]);
  });

  it('o‘ziga yozib, rahbar tasdiqlagan puldan savol yo‘q', async () => {
    await pay(ids.cashier, cashier);
    const [{ id }] = await ds.query<{ id: string }[]>(
      'SELECT id FROM self_payout_requests',
    );
    await payroll.approveSelfPayout(id, admin);
    expect(await ds.getRepository(EmployeePayment).count()).toBe(1);
    expect(await ds.getRepository(EmployeePayReceipt).count()).toBe(0);
  });
});

describe('kassirdan kassirga — rahbar tasdig‘i bilan', () => {
  const second = actor(ids.cashier2, UserRole.CASHIER);
  const approve = async () => {
    const [{ id }] = await ds.query<{ id: string }[]>(
      'SELECT id FROM self_payout_requests',
    );
    return payroll.approveSelfPayout(id, admin);
  };

  it('tasdiqqacha savol yo‘q, tasdiqdan keyin oluvchi kassirdan so‘raladi', async () => {
    await pay(ids.cashier2, cashier);
    expect(await receipts.mine(second)).toEqual([]);
    deliver.mockClear();
    await approve();
    expect(sent()).toEqual([
      ['pay_given', ids.cashier2, 300_000],
      ['self_payout_approved_other', ids.cashier, 300_000],
    ]);
    expect(await receipts.mine(second)).toMatchObject([
      { amount: 300_000, state: 'waiting' },
    ]);
  });

  it('kassada pul yetmay tasdiq o‘tmasa — na savol, na «berdi» xabari', async () => {
    await pay(ids.cashier2, cashier, { amount: START + 1 });
    deliver.mockClear();
    await expect(approve()).rejects.toThrow('Kassada buncha naqd yo‘q');
    expect(sent()).toEqual([]);
    expect(await ds.getRepository(EmployeePayReceipt).count()).toBe(0);
  });
});

describe('javob va qaror daftarga tegmaydi', () => {
  it('«Oldim» — savol yopiladi, qayta javob berib bo‘lmaydi', async () => {
    await pay(ids.washer, cashier);
    const before = await ledgerState();
    const [r] = await open();
    await expect(
      receipts.answer(r.id, { answer: 'received' }, cashier),
    ).rejects.toThrow('tegishli emas');
    await receipts.answer(r.id, { answer: 'received' }, washer);
    expect(await open()).toEqual([]);
    expect(await ledgerState()).toEqual(before);
    await expect(
      receipts.answer(r.id, { answer: 'not_received' }, washer),
    ).rejects.toThrow('yopilgan');
    expect((await receipts.states([await payId()])).get(await payId())).toBe(
      'received',
    );
  });

  it('«Olmadim» → «Berilmagan» → pulni olgach «Oldim»', async () => {
    await pay(ids.washer, cashier);
    const before = await ledgerState();
    const [r] = await open();
    await expect(
      receipts.decide(r.id, { decision: 'given' }, admin),
    ).rejects.toThrow('hal qilingan');
    deliver.mockClear();
    await receipts.answer(
      r.id,
      { answer: 'not_received', note: 'Dam olishda edim' },
      washer,
    );
    expect(sent()).toEqual([
      ['pay_not_received', ids.admin, 300_000],
      ['pay_not_received_giver', ids.cashier, 300_000],
    ]);
    expect(await receipts.disputed()).toMatchObject([
      { state: 'not_received', answerNote: 'Dam olishda edim' },
    ]);
    deliver.mockClear();
    await receipts.decide(r.id, { decision: 'not_given' }, admin);
    expect(sent()).toEqual([
      ['pay_decided_not_given', ids.washer, 300_000],
      ['pay_decided_not_given_giver', ids.cashier, 300_000],
    ]);
    expect(await open()).toMatchObject([{ state: 'to_give' }]);
    await receipts.answer(r.id, { answer: 'received' }, washer);
    expect(await receipts.disputed()).toEqual([]);
    expect(await ledgerState()).toEqual(before);
  });

  it('«Berilgan» — savol tugaydi, xodim endi o‘zgartira olmaydi', async () => {
    await pay(ids.washer, cashier);
    const [r] = await open();
    await receipts.answer(r.id, { answer: 'not_received' }, washer);
    await receipts.decide(r.id, { decision: 'given' }, admin);
    expect(await open()).toEqual([]);
    await expect(
      receipts.answer(r.id, { answer: 'received' }, washer),
    ).rejects.toThrow('yopilgan');
    await expect(
      receipts.decide(r.id, { decision: 'not_given' }, admin),
    ).rejects.toThrow('hal qilingan');
  });
});

describe('to‘lov keyin o‘zgarsa', () => {
  it('«Oldim» dan keyin summa oshirilsa — yangi summa qaytadan so‘raladi', async () => {
    await pay(ids.washer, cashier);
    await receipts.answer((await open())[0].id, { answer: 'received' }, washer);
    deliver.mockClear();
    await payroll.updatePayment(await payId(), { amount: 900_000 }, cashier);
    expect(sent()).toEqual([['pay_given_changed', ids.washer, 900_000]]);
    expect(await open()).toMatchObject([{ amount: 900_000, state: 'waiting' }]);
  });

  it('faqat izoh o‘zgarsa — savol berilmaydi', async () => {
    await pay(ids.washer, cashier);
    await receipts.answer((await open())[0].id, { answer: 'received' }, washer);
    await payroll.updatePayment(await payId(), { note: 'Yanvar' }, cashier);
    expect(await open()).toEqual([]);
  });

  it('«Olmadim» hal bo‘lguncha summani kassir o‘zgartira olmaydi', async () => {
    await pay(ids.washer, cashier);
    await receipts.answer(
      (await open())[0].id,
      { answer: 'not_received' },
      washer,
    );
    await expect(
      payroll.updatePayment(await payId(), { amount: 299_000 }, cashier),
    ).rejects.toThrow('faqat rahbar');
    expect(await drawerBalance()).toBe(-300_000);
  });

  it('o‘chirilsa — savol ham yo‘qoladi, kim nima degani bazada qoladi', async () => {
    await pay(ids.washer, cashier);
    await receipts.answer(
      (await open())[0].id,
      { answer: 'not_received' },
      washer,
    );
    await payroll.deletePayment(await payId(), admin);
    expect(await open()).toEqual([]);
    expect(await receipts.disputed()).toEqual([]);
    expect(await drawerBalance()).toBe(0);
    const [kept] = await ds.getRepository(EmployeePayReceipt).find();
    expect(kept).toMatchObject({ answer: 'not_received' });
    expect(kept.closedAt).not.toBeNull();
  });

  it('boshqa korxona javobni ko‘rmaydi va o‘zgartira olmaydi', async () => {
    await pay(ids.washer, cashier);
    const [r] = await open();
    company = '99999999-9999-4999-8999-999999999999';
    expect(await open()).toEqual([]);
    await expect(
      receipts.answer(r.id, { answer: 'received' }, washer),
    ).rejects.toThrow('topilmadi');
  });
});

it('migratsiya entity bilan bir xil sxema yaratadi', async () => {
  const runner = ds.createQueryRunner();
  const migration = new EmployeePayReceipts1801300000000();
  await migration.down(runner);
  await migration.up(runner);
  await runner.release();
  const { upQueries } = await ds.driver.createSchemaBuilder().log();
  expect(
    upQueries
      .map((q) => q.query)
      .filter((q) => q.includes('employee_pay_receipts'))
      .filter((q) => !/FOREIGN KEY|DROP CONSTRAINT/.test(q)),
  ).toEqual([]);
});
