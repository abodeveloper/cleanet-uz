import { ForbiddenException } from '@nestjs/common';
import { join } from 'path';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import {
  MoneyPlaceKind,
  PayrollPaymentType,
  UserRole,
} from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { Payment } from '../../entities/payment.entity';
import { User } from '../../entities/user.entity';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { LedgerService } from '../ledger/ledger.service';
import { MoneyPlaceResolver } from '../ledger/money-place-resolver.service';
import { PayrollService } from './payroll.service';

/**
 * Xodimga berilgan pul KIMNING kassasidan chiqadi (2026-12-29):
 * rahbar bergan bonus kassirda kamomad chiqarmasin, kassir esa rahbar
 * kassasidan berilgan to'lovni o'zgartira olmasin.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  user: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
};
const DATABASE = `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_pay_source`;
const COMPANY = '11111111-1111-4111-8111-111111111111';
const ids = {
  admin: '22222222-2222-4222-8222-222222222221',
  cashier: '22222222-2222-4222-8222-222222222222',
  washer: '22222222-2222-4222-8222-222222222223',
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
let drawer: string;
let ownerCash: string;

const balance = async (placeId: string) => {
  const rows = (await ds.query(
    `SELECT COALESCE(SUM(debit - credit), 0) AS s FROM ledger_entries
      WHERE account = 'cash' AND place_id = $1`,
    [placeId],
  )) as { s: string }[];
  return Number(rows[0].s);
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
  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Test' }));
  const users = ds.getRepository(User);
  let n = 1;
  for (const [id, role] of [
    [ids.admin, UserRole.COMPANY_ADMIN],
    [ids.cashier, UserRole.CASHIER],
    [ids.washer, UserRole.WASHER],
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

  const tenantService = { requireCompanyId: () => COMPANY };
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
  // Faqat shu ikki yo'lga kerakli qismlar: qolgan 20 dan ortiq bog'liqlik
  // (tarif, davr, rag'bat) pul joyiga aloqador emas.
  payroll = Object.assign(
    Object.create(PayrollService.prototype) as PayrollService,
    {
      // Xodim tasdig'i — o'z testida (`pay-receipt.int.spec.ts`).
      payReceipts: {
        open: () => Promise.resolve(null),
        resync: () => Promise.resolve(null),
        notifyGiven: () => Promise.resolve(),
        assertAmountEditable: () => Promise.resolve(),
      },
      tenantService,
      dataSource: ds,
      userRepo: users,
      ledgerService,
      periodLock: { assertOpen: () => Promise.resolve() },
      reimbursements: { reallocate: () => Promise.resolve() },
      audit: { record: () => Promise.resolve() },
      lossCases: { findCaseIdForItem: () => Promise.resolve(null) },
      notifyAdjustment: () => Promise.resolve(),
    } as object,
  );
  drawer = await ds.transaction((m) =>
    resolver.singleton(m, COMPANY, MoneyPlaceKind.CASH_DRAWER),
  );
  ownerCash = await ds.transaction((m) =>
    resolver.ownerCashFor(m, COMPANY, ids.admin),
  );
  // Yo'q pul berilmaydi (2027-01-02) — ikki kassaga ham boshlang'ich pul.
  for (const place of [drawer, ownerCash]) {
    for (const [account, placeId, debit, credit] of [
      ['cash', place, 9_000_000, 0],
      ['opening_equity', null, 0, 9_000_000],
    ] as const) {
      await ds.query(
        `INSERT INTO ledger_entries (company_id, transaction_id, account, place_id, debit, credit, entry_type, ref_type, occurred_at)
         VALUES ($1, $1, $2, $3, $4, $5, 'adjustment', 'manual', now() - interval '3 days')`,
        [COMPANY, account, placeId, debit, credit],
      );
    }
  }
}, 120000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

const bonus = (user: AuthUser, amount: number) =>
  payroll.recordAdjustment(
    {
      workerId: ids.washer,
      type: PayrollAdjustmentType.BONUS,
      amount,
      note: 'Yaxshi ish',
      paidInCash: true,
    },
    user,
  );

describe('naqd bonus — pul bergan odamning kassasidan', () => {
  it('rahbar bersa rahbar kassasidan, kassirning kassasi o‘zgarmaydi', async () => {
    const before = [await balance(drawer), await balance(ownerCash)];
    await bonus(admin, 100_000);
    expect(await balance(drawer)).toBe(before[0]);
    expect(await balance(ownerCash)).toBe(before[1] - 100_000);
  });

  it('kassir bersa kassadan', async () => {
    const before = [await balance(drawer), await balance(ownerCash)];
    await bonus(cashier, 50_000);
    expect(await balance(drawer)).toBe(before[0] - 50_000);
    expect(await balance(ownerCash)).toBe(before[1]);
  });
});

describe('to‘lovni tahrirlash — faqat pulni bergan joy egasi', () => {
  const paid = (sourcePlaceId: string) =>
    ds.getRepository(EmployeePayment).save(
      ds.getRepository(EmployeePayment).create({
        companyId: COMPANY,
        workerId: ids.washer,
        amount: '1000000.00',
        type: PayrollPaymentType.SETTLEMENT,
        paidAt: new Date(),
        recordedById: ids.admin,
        sourcePlaceId,
      }),
    );

  it('kassir rahbar kassasidan berilgan summani o‘zgartira olmaydi', async () => {
    const p = await paid(ownerCash);
    const before = await balance(ownerCash);
    await expect(
      payroll.updatePayment(p.id, { amount: 5_000_000 }, cashier),
    ).rejects.toBeInstanceOf(ForbiddenException);
    // O'z kassasiga ko'chirib olish ham — o'sha pulga tegish.
    await expect(
      payroll.updatePayment(p.id, { sourcePlaceId: drawer }, cashier),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const row = await ds
      .getRepository(EmployeePayment)
      .findOneByOrFail({ id: p.id });
    expect(Number(row.amount)).toBe(1_000_000);
    expect(await balance(ownerCash)).toBe(before);
  });

  it('kassir o‘z kassasidan berganini tuzatadi va daftarda ismi qoladi', async () => {
    const p = await paid(drawer);
    await payroll.updatePayment(p.id, { amount: 900_000 }, cashier);
    const rows = await ds
      .getRepository(LedgerEntry)
      .find({ where: { refId: p.id } });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.createdById === ids.cashier)).toBe(true);
  });
});
