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
import { SelfPayoutRequest } from '../../entities/self-payout-request.entity';
import { User } from '../../entities/user.entity';
import { LedgerService } from '../ledger/ledger.service';
import { MoneyPlaceResolver } from '../ledger/money-place-resolver.service';
import { PayrollService } from './payroll.service';
import { SelfPayoutService } from './self-payout.service';

/**
 * Kassir O'ZIGA yozgan pul rahbar tasdiqlagandan keyingina chiqadi
 * (egasi, 2027-01-01). Haqiqiy baza: pul, daftar va so'rov birga tekshiriladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  user: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
};
const DATABASE = `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_self_payout`;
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
const counts = async () => ({
  payments: await ds.getRepository(EmployeePayment).count(),
  adjustments: await ds.getRepository(PayrollAdjustment).count(),
  expenses: await ds.getRepository(Expense).count(),
  // Boshlang'ich pulning ikki qatoridan tashqari.
  ledger: (await ds.getRepository(LedgerEntry).count()) - 2,
});
const NOTHING = { payments: 0, adjustments: 0, expenses: 0, ledger: 0 };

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
      workerId: ids.cashier,
      type: PayrollAdjustmentType.BONUS,
      amount: 100_000,
      note: 'Yaxshi ish',
      paidInCash,
    },
    cashier,
  );
const onlyRequest = async () => {
  const rows = await ds
    .getRepository(SelfPayoutRequest)
    .find({ order: { createdAt: 'DESC' } });
  return rows[0];
};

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
  const audit = { record: () => Promise.resolve() };
  selfPayouts = new SelfPayoutService(
    ds,
    tenantService as never,
    audit as never,
    { deliver } as never,
    {
      byRole: () => Promise.resolve([ids.admin]),
      nameById: () => Promise.resolve('Ikkinchi kassir'),
      actorById: (_: string, id: string) =>
        Promise.resolve({
          name: 'Aziz',
          role: id === ids.admin ? UserRole.COMPANY_ADMIN : UserRole.CASHIER,
        }),
    } as never,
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
      // Xodim tasdig'i — o'z testida (`pay-receipt.int.spec.ts`).
      payReceipts: {
        open: () => Promise.resolve(null),
        resync: () => Promise.resolve(null),
        notifyGiven: () => Promise.resolve(),
        assertAmountEditable: () => Promise.resolve(),
      },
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

describe('kassir o‘ziga yozsa — pul chiqmaydi, rahbarga so‘rov boradi', () => {
  it.each([
    ['maosh', () => pay(ids.cashier, cashier)],
    [
      'xarajat qaytarish',
      () =>
        pay(ids.cashier, cashier, { type: PayrollPaymentType.REIMBURSEMENT }),
    ],
    ['naqd mukofot', () => bonus(true)],
    ['hisobga yoziladigan mukofot', () => bonus(false)],
  ])('%s', async (_name, write) => {
    expect(await write()).toMatchObject({ pendingApproval: true });
    expect(await counts()).toEqual(NOTHING);
    expect(await drawerBalance()).toBe(0);
    const [, inApp] = deliver.mock.calls[0] as [
      string,
      { recipientId: string; type: string }[],
    ];
    expect(inApp.map((n) => [n.recipientId, n.type])).toEqual([
      [ids.admin, 'self_payout_requested'],
    ]);
  });

  it('yopilgan kunni «o‘zimga bergandim» deb tuzatish ham kutadi', async () => {
    const closedAt = new Date(Date.now() - 86_400_000);
    const close = await ds.getRepository(CashCloseRecord).save({
      companyId: COMPANY,
      placeId: drawer,
      businessDate: closedAt.toISOString().slice(0, 10),
      closedAt,
      expectedCash: '300000.00',
      countedCash: '0.00',
      difference: '-300000.00',
    } as never as CashCloseRecord);
    await pay(ids.cashier, cashier, { cashCloseId: close.id });
    expect(await counts()).toEqual(NOTHING);
    // Tasdiqlansa: kamomadni izohlaydi, bugungi naqdga tegmaydi.
    await payroll.approveSelfPayout((await onlyRequest()).id, admin);
    const [row] = await ds.getRepository(EmployeePayment).find();
    expect(row.cashCloseId).toBe(close.id);
    // Pul allaqachon olingan: «olishingiz mumkin» degan xabar ketmasin.
    const sent = deliver.mock.calls.map(
      (c: [string, { data: { msg: string } }[]]) => c[1][0].data.msg,
    );
    expect(sent).toEqual([
      'self_payout_requested_closed',
      'self_payout_approved_closed',
    ]);
    expect(await drawerBalance()).toBe(0);
  });

  it('ikkinchi so‘rov birinchisi hal bo‘lguncha ochilmaydi', async () => {
    const both = await Promise.allSettled([
      pay(ids.cashier, cashier),
      pay(ids.cashier, cashier),
    ]);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await ds.getRepository(SelfPayoutRequest).count()).toBe(1);
  });

  it('boshqa xodimga pul berish va o‘ziga jarima — avvalgidek darhol', async () => {
    await pay(ids.washer, cashier);
    expect(await drawerBalance()).toBe(-300_000);
    expect(await ds.getRepository(SelfPayoutRequest).count()).toBe(0);
    await payroll.recordAdjustment(
      {
        workerId: ids.cashier,
        type: PayrollAdjustmentType.PENALTY,
        penaltyType: 'other' as never,
        amount: 10_000,
        note: 'Kechikdim',
      },
      cashier,
    );
    expect(await ds.getRepository(PayrollAdjustment).count()).toBe(1);
  });
});

describe('rahbar qarori', () => {
  it('tasdiq — pul kassirning kassasidan, uning nomidan, bir marta', async () => {
    await pay(ids.cashier, cashier);
    const { id } = await onlyRequest();
    const twice = await Promise.allSettled([
      payroll.approveSelfPayout(id, admin),
      payroll.approveSelfPayout(id, admin),
    ]);
    expect(twice.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rows = await ds.getRepository(EmployeePayment).find();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      workerId: ids.cashier,
      recordedById: ids.cashier,
      sourcePlaceId: drawer,
    });
    expect(await drawerBalance()).toBe(-300_000);
    const cash = await ds
      .getRepository(LedgerEntry)
      .findBy({ account: LedgerAccount.CASH, refId: rows[0].id });
    expect(cash.map((l) => l.createdById)).toEqual([ids.cashier]);
    expect(await onlyRequest()).toMatchObject({
      status: 'approved',
      reviewedById: ids.admin,
      resultId: rows[0].id,
    });
  });

  it('naqd mukofot tasdig‘i — xarajatda tasdiqlagan rahbar turadi', async () => {
    await bonus(true);
    await payroll.approveSelfPayout((await onlyRequest()).id, admin);
    expect(await drawerBalance()).toBe(-100_000);
    const [expense] = await ds.getRepository(Expense).find();
    expect(expense).toMatchObject({
      createdById: ids.cashier,
      reviewedById: ids.admin,
    });
  });

  it('hisobga yoziladigan mukofot tasdig‘i kassaga tegmaydi', async () => {
    await bonus(false);
    await payroll.approveSelfPayout((await onlyRequest()).id, admin);
    expect(await ds.getRepository(PayrollAdjustment).count()).toBe(1);
    expect(await drawerBalance()).toBe(0);
  });

  it('rad etish hech narsa yozmaydi, keyin qayta so‘rasa bo‘ladi', async () => {
    await pay(ids.cashier, cashier);
    const { id } = await onlyRequest();
    await selfPayouts.reject(id, 'Keyingi hafta', admin);
    expect(await counts()).toEqual(NOTHING);
    await expect(payroll.approveSelfPayout(id, admin)).rejects.toThrow(
      'allaqachon hal qilingan',
    );
    expect(await pay(ids.cashier, cashier)).toMatchObject({
      pendingApproval: true,
    });
  });

  it('o‘z so‘rovini o‘zi tasdiqlay olmaydi — keyin rahbar bo‘lsa ham', async () => {
    await pay(ids.cashier, cashier);
    await ds
      .getRepository(User)
      .update(ids.cashier, { role: UserRole.COMPANY_ADMIN });
    await expect(
      payroll.approveSelfPayout(
        (await onlyRequest()).id,
        actor(ids.cashier, UserRole.COMPANY_ADMIN),
      ),
    ).rejects.toThrow('o‘zingiz tasdiqlay olmaysiz');
    expect(await counts()).toEqual(NOTHING);
  });

  it('yozib bo‘lmasa so‘rov kutayotganicha qoladi', async () => {
    await pay(ids.cashier, cashier);
    const { id } = await onlyRequest();
    await ds.getRepository(User).update(ids.cashier, { role: UserRole.WASHER });
    await expect(payroll.approveSelfPayout(id, admin)).rejects.toThrow();
    expect(await counts()).toEqual(NOTHING);
    expect((await onlyRequest()).status).toBe('pending');
  });

  it('boshqa korxona rahbari so‘rovni topa olmaydi', async () => {
    await pay(ids.cashier, cashier);
    const { id } = await onlyRequest();
    company = '99999999-9999-4999-8999-999999999999';
    await expect(payroll.approveSelfPayout(id, admin)).rejects.toThrow(
      'So‘rov topilmadi',
    );
    await expect(selfPayouts.reject(id, 'yo‘q', admin)).rejects.toThrow(
      'So‘rov topilmadi',
    );
    expect(await selfPayouts.pending(admin)).toEqual([]);
  });

  it('bekor qilish — faqat so‘ragan odamning o‘zi', async () => {
    await pay(ids.cashier, cashier);
    const { id } = await onlyRequest();
    await expect(selfPayouts.cancel(id, admin)).rejects.toThrow();
    await selfPayouts.cancel(id, cashier);
    expect((await onlyRequest()).status).toBe('cancelled');
  });
});

it('tasdiqlangan summani kassir keyin o‘zgartira olmaydi, izohini tuzatadi', async () => {
  await pay(ids.cashier, cashier);
  await payroll.approveSelfPayout((await onlyRequest()).id, admin);
  const [row] = await ds.getRepository(EmployeePayment).find();
  await expect(
    payroll.updatePayment(row.id, { amount: 5_000_000 }, cashier),
  ).rejects.toThrow('kassir o‘zgartira olmaydi');
  await payroll.updatePayment(row.id, { note: 'Dekabr' }, cashier);
  expect(await drawerBalance()).toBe(-300_000);
});

describe('kassir boshqa kassirga — bir-biriga yozib berish ham kutadi', () => {
  const other = actor(ids.cashier2, UserRole.CASHIER);

  it('pul so‘ragan kassirning nomidan chiqadi, matni «o‘ziga» demaydi', async () => {
    expect(await pay(ids.cashier2, cashier)).toMatchObject({
      pendingApproval: true,
    });
    expect(await counts()).toEqual(NOTHING);
    const row = await onlyRequest();
    expect(row).toMatchObject({
      workerId: ids.cashier2,
      requestedById: ids.cashier,
    });
    // Oluvchi so'rovni bekor qila olmaydi — u uniki emas.
    await expect(selfPayouts.cancel(row.id, other)).rejects.toThrow();
    await payroll.approveSelfPayout(row.id, admin);
    const [paid] = await ds.getRepository(EmployeePayment).find();
    expect(paid).toMatchObject({
      workerId: ids.cashier2,
      recordedById: ids.cashier,
    });
    expect(await drawerBalance()).toBe(-300_000);
    const sent = deliver.mock.calls.map(
      (c: [string, { recipientId: string; data: { msg: string } }[]]) => [
        c[1][0].recipientId,
        c[1][0].data.msg,
      ],
    );
    expect(sent).toEqual([
      [ids.admin, 'self_payout_requested_other'],
      [ids.cashier, 'self_payout_approved_other'],
    ]);
    await expect(
      payroll.updatePayment(paid.id, { amount: 900_000 }, cashier),
    ).rejects.toThrow('kassir o‘zgartira olmaydi');
  });

  it('eski so‘rov (so‘ragani yozilmagan) kassirning ro‘yxatida qoladi, bekor qila oladi', async () => {
    await pay(ids.cashier, cashier);
    const { id } = await onlyRequest();
    await ds
      .getRepository(SelfPayoutRequest)
      .update(id, { requestedById: null });
    expect((await selfPayouts.pending(cashier)).map((r) => r.id)).toEqual([id]);
    expect(await selfPayouts.pending(other)).toEqual([]);
    await selfPayouts.cancel(id, cashier);
  });

  it('rahbar kassirga o‘zi bersa — darhol', async () => {
    await payroll.recordAdjustment(
      {
        workerId: ids.cashier,
        type: PayrollAdjustmentType.BONUS,
        amount: 50_000,
        note: 'Rahmat',
      },
      admin,
    );
    expect(await ds.getRepository(SelfPayoutRequest).count()).toBe(0);
    expect(await ds.getRepository(PayrollAdjustment).count()).toBe(1);
  });
});

describe('kassada yo‘q pul berilmaydi', () => {
  it('rahbar o‘z kassasidan bersa — to‘silmaydi (o‘z cho‘ntagi bo‘lishi mumkin)', async () => {
    await pay(ids.washer, admin);
    expect(await ds.getRepository(EmployeePayment).count()).toBe(1);
    expect(await drawerBalance()).toBe(0);
  });

  it('maosh va naqd mukofot rad etiladi, hech narsa yozilmaydi', async () => {
    await expect(
      pay(ids.washer, cashier, { amount: START + 1 }),
    ).rejects.toThrow('Kassada buncha naqd yo‘q');
    await expect(
      payroll.recordAdjustment(
        {
          workerId: ids.washer,
          type: PayrollAdjustmentType.BONUS,
          amount: START + 1,
          note: 'Yaxshi ish',
          paidInCash: true,
        },
        cashier,
      ),
    ).rejects.toThrow('Kassada buncha naqd yo‘q');
    expect(await counts()).toEqual(NOTHING);
    // Oxirgi so'migacha bersa bo'ladi.
    await pay(ids.washer, cashier, { amount: START });
    expect(await drawerBalance()).toBe(-START);
  });

  it('ikki parallel to‘lov bitta qoldiqni ikki marta ishlatmaydi', async () => {
    const both = await Promise.allSettled([
      pay(ids.washer, cashier, { amount: 700_000 }),
      pay(ids.washer, cashier, { amount: 700_000 }),
    ]);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await drawerBalance()).toBe(-700_000);
  });

  it('tahrirda eski summa avval qaytadi; oshirish esa qoldiqdan o‘tmaydi', async () => {
    await pay(ids.washer, cashier, { amount: 800_000 });
    const [row] = await ds.getRepository(EmployeePayment).find();
    await payroll.updatePayment(row.id, { amount: 1_000_000 }, cashier);
    expect(await drawerBalance()).toBe(-1_000_000);
    await expect(
      payroll.updatePayment(row.id, { amount: 1_100_000 }, cashier),
    ).rejects.toThrow('Kassada buncha naqd yo‘q');
    expect(await drawerBalance()).toBe(-1_000_000);
  });

  it('allaqachon manfiy kassani yaxshilaydigan tuzatish o‘tadi', async () => {
    await pay(ids.washer, cashier, { amount: 900_000 });
    await fill(-500_000);
    const [row] = await ds.getRepository(EmployeePayment).find();
    await payroll.updatePayment(row.id, { amount: 600_000 }, cashier);
    expect(await drawerBalance()).toBe(-1_100_000);
  });

  it('tasdiq paytida pul yetmasa — so‘rov kutayotganicha qoladi', async () => {
    await pay(ids.cashier, cashier, { amount: START + 1 });
    await expect(
      payroll.approveSelfPayout((await onlyRequest()).id, admin),
    ).rejects.toThrow('Kassada buncha naqd yo‘q');
    expect((await onlyRequest()).status).toBe('pending');
  });
});
