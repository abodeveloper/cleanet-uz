import { join } from 'path';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import {
  OrderLifecycleStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { CashHandoverShort } from '../../entities/cash-handover-short.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Payment } from '../../entities/payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { User } from '../../entities/user.entity';
import { PeriodLockService } from '../../common/services/period-lock.service';
import { CashHandoverEvidence1801200000000 } from '../../migrations/1801200000000-CashHandoverEvidence';
import { LedgerService } from '../ledger/ledger.service';
import { MoneyPlaceResolver } from '../ledger/money-place-resolver.service';
import { MoneyPlacesService } from '../ledger/money-places.service';
import { CashCloseService } from '../reports/cash-close.service';
import { CashHandoverService } from './cash-handover.service';
import { PaymentsService } from './payments.service';
import { WaiverRequestsService } from './waiver-requests.service';
import { splitOrderPayments } from './split-order-payments';

/**
 * Naqdni kassirga topshirish dalillari (cash-model.md, 30–31-qatorlar) —
 * haqiqiy bazada. Asosiy talab: «Topshirdim», javob va rahbar qarori pulni
 * QIMIRLATMAYDI, pul faqat kassir qabul qilganda o'tadi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  user: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
};
const DATABASE = `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_handover`;
const COMPANY = '11111111-1111-4111-8111-111111111111';
const CUSTOMER = '33333333-3333-4333-8333-333333333333';
const id = (n: number) => `22222222-2222-4222-8222-22222222222${n}`;
const actor = (userId: string, role: UserRole) =>
  ({ userId, sub: userId, companyId: COMPANY, role }) as AuthUser;
const admin = actor(id(1), UserRole.COMPANY_ADMIN);
const cashier = actor(id(2), UserRole.CASHIER);
const driver = actor(id(3), UserRole.DRIVER);
const other = actor(id(4), UserRole.DRIVER);

let ds: DataSource;
let payments: PaymentsService;
let handover: CashHandoverService;
let close: CashCloseService;
let orderNo = 0;
const deliver = jest.fn().mockResolvedValue(undefined);

/** Kimga qaysi xabar ketgani: `kalit → oluvchilar`. */
const sent = () =>
  deliver.mock.calls.flatMap(([, rows]) =>
    (rows as { recipientId: string; data: { msg: string } }[]).map((r) => [
      r.data.msg,
      r.recipientId,
    ]),
  );
const ledgerState = async () => {
  const [row] = await ds.query<{ n: string; cash: string }[]>(
    `SELECT COUNT(*) AS n,
            COALESCE(SUM(debit - credit) FILTER (WHERE account = 'cash'), 0) AS cash
       FROM ledger_entries`,
  );
  return { rows: Number(row.n), cash: Number(row.cash) };
};
const collect = async (
  amount: number,
  over: Partial<Payment> = {},
): Promise<Payment> => {
  orderNo += 1;
  const order = await ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      companyId: COMPANY,
      orderNumber: orderNo,
      customerId: CUSTOMER,
      status: OrderLifecycleStatus.COMPLETED,
      totalAmount: amount.toFixed(2),
      paidAmount: amount.toFixed(2),
    }),
  );
  return ds.getRepository(Payment).save(
    ds.getRepository(Payment).create({
      companyId: COMPANY,
      orderId: order.id,
      amount: amount.toFixed(2),
      paymentMethod: PaymentMethod.CASH,
      status: PaymentStatus.PENDING,
      type: PaymentType.ORDER,
      collectedById: driver.userId,
      ...over,
    }),
  );
};
const mine = async () => payments.findMyPendingHandovers(driver);
/** 500 000 dan 300 000 qabul qilingan holat. */
const shortOf200 = async () => {
  const p = await collect(500_000);
  await handover.handOver(driver, 500_000);
  await payments.confirmHandover(p.id, cashier, 300_000, 'Kam chiqdi');
  const [rest] = await mine();
  return { paid: p, rest, short: rest.short! };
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

  const tenant = { requireCompanyId: () => COMPANY } as any;
  const notifications = { deliver } as any;
  const recipients = {
    actorById: async () => ({ name: 'Test', role: UserRole.CASHIER }),
    cashReceivers: async () => [cashier.userId],
    byRole: async () => [admin.userId],
    byAction: async () => [],
    nameById: async () => null,
  } as any;
  const resolver = new MoneyPlaceResolver();
  const ledger = new LedgerService(
    ds.getRepository(LedgerEntry),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds.getRepository(EmployeePayment),
    ds.getRepository(PayrollAdjustment),
    tenant,
    ds,
    resolver,
  );
  const places = new MoneyPlacesService(
    ds.getRepository(MoneyTransfer),
    ds,
    tenant,
    ledger,
    resolver,
    new PeriodLockService(ds.getRepository(CashCloseRecord), tenant),
    notifications,
    recipients,
  );
  close = new CashCloseService(
    ds.getRepository(CashCloseRecord),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds,
    tenant,
    resolver,
    ledger,
    places,
  );
  handover = new CashHandoverService(ds, tenant, notifications, recipients);
  payments = new PaymentsService(
    ds.getRepository(Payment),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    ds.getRepository(OrderItem),
    ds.getRepository(Company),
    tenant,
    ds,
    { log: async () => undefined } as any,
    { freezeOrderDeliveryPercent: async () => undefined } as any,
    ledger,
    { record: async () => undefined } as any,
    { record: async () => undefined } as any,
    // Sof hisob metodlari haqiqiy servisdan (`refund.int.spec.ts` kabi).
    Object.assign(Object.create(WaiverRequestsService.prototype), {
      sumPendingForOrder: async () => 0,
    }) as WaiverRequestsService,
    { can: async () => true } as any,
    { isCheckoutReady: async () => false } as any,
    { get: () => null } as any,
    handover,
  );

  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Test' }));
  await ds.getRepository(User).save(
    [admin, cashier, driver, other].map((u, i) =>
      ds.getRepository(User).create({
        id: u.userId,
        companyId: COMPANY,
        fullName: `${u.role} ${i}`,
        phone: `+99890000000${i}`,
        passwordHash: 'x',
        role: u.role,
      }),
    ),
  );
  await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      id: CUSTOMER,
      companyId: COMPANY,
      fullName: 'Mijoz',
      phoneNumber: '+998911111111',
    }),
  );
}, 60_000);

beforeEach(async () => {
  await ds.query(
    'TRUNCATE orders, payments, ledger_entries, cash_handover_shorts, cash_close_records CASCADE',
  );
  deliver.mockClear();
});
afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

describe('30. «Topshirdim»', () => {
  it('pul qimirlamaydi, kassirga bitta xabar boradi, qabulda bir marta kiradi', async () => {
    const a = await collect(300_000);
    await collect(200_000);
    const before = await ledgerState();
    await handover.handOver(driver, 500_000);
    expect(await ledgerState()).toEqual(before);
    expect(sent()).toEqual([['cash_handed_over', cashier.userId]]);
    expect((await mine()).every((p) => p.handedOverAt)).toBe(true);

    await payments.confirmHandover(a.id, cashier);
    expect((await ledgerState()).cash).toBe(300_000);
    // Dalil qabuldan keyin ham qoladi.
    const kept = await ds.getRepository(Payment).findOneByOrFail({ id: a.id });
    expect(kept.status).toBe(PaymentStatus.COMPLETED);
    expect(kept.handedOverAt).not.toBeNull();
  });

  it('ekrandagi summa eskirgan bo‘lsa — rad, hech narsa belgilanmaydi', async () => {
    await collect(300_000);
    await expect(handover.handOver(driver, 200_000)).rejects.toThrow(
      'Summa o‘zgargan',
    );
    expect((await mine())[0].handedOverAt).toBeNull();
    expect(deliver).not.toHaveBeenCalled();
  });

  it('ikki marta bosilsa ikkinchisi rad; keyin yig‘ilgan pul alohida topshiriladi', async () => {
    await collect(300_000);
    await handover.handOver(driver, 300_000);
    await expect(handover.handOver(driver, 300_000)).rejects.toThrow(
      'Topshiriladigan naqd pul yo‘q',
    );
    await collect(50_000);
    await expect(handover.handOver(driver, 50_000)).resolves.toEqual({
      total: '50000.00',
    });
  });

  it('faqat o‘zining naqdi: Click va boshqa haydovchi puli kirmaydi', async () => {
    await collect(300_000);
    await collect(70_000, { paymentMethod: PaymentMethod.CLICK });
    await collect(90_000, { collectedById: other.userId });
    await expect(handover.handOver(driver, 300_000)).resolves.toEqual({
      total: '300000.00',
    });
  });

  it('qabul qilinguncha bekor qilinadi, qabuldan keyin — yo‘q', async () => {
    const p = await collect(300_000);
    await handover.handOver(driver, 300_000);
    await handover.undoHandOver(driver);
    expect((await mine())[0].handedOverAt).toBeNull();
    await handover.handOver(driver, 300_000);
    await payments.confirmHandover(p.id, cashier);
    await expect(handover.undoHandOver(driver)).rejects.toThrow(
      'qabul qilib bo‘lgan',
    );
  });

  it('topshirilgan avansni yig‘gan odam bekor qila olmaydi', async () => {
    const p = await collect(100_000, { type: PaymentType.ADVANCE });
    await handover.handOver(driver, 100_000);
    await expect(payments.cancelAdvance(p.id, driver)).rejects.toThrow(
      '«Topshirdim»',
    );
    await handover.undoHandOver(driver);
    await expect(payments.cancelAdvance(p.id, driver)).resolves.toBeTruthy();
  });
});

describe('Kassir ko‘rgan pulnigina qabul qiladi', () => {
  it('ro‘yxatda yo‘q pul qo‘shilmaydi, summa farq qilsa hech narsa o‘tmaydi', async () => {
    const a = await collect(300_000);
    await collect(50_000);
    await expect(
      payments.confirmDriverHandover(driver.userId, cashier, {
        paymentIds: [a.id],
        expectedTotal: 250_000,
      }),
    ).rejects.toThrow('Summa o‘zgargan');
    expect((await ledgerState()).cash).toBe(0);
    await payments.confirmDriverHandover(driver.userId, cashier, {
      paymentIds: [a.id],
      expectedTotal: 300_000,
    });
    expect((await ledgerState()).cash).toBe(300_000);
    expect(await mine()).toHaveLength(1);
  });

  it('eski mijoz ro‘yxat yubormaydi — avvalgidek hammasi', async () => {
    await collect(300_000);
    await collect(50_000);
    await payments.confirmDriverHandover(driver.userId, cashier);
    expect((await ledgerState()).cash).toBe(350_000);
  });
});

describe('31. Kam qabul qilindi', () => {
  it('sanalgan pul darhol kiradi, xodimga aniq summa bilan xabar boradi', async () => {
    const { short, paid } = await shortOf200();
    expect((await ledgerState()).cash).toBe(300_000);
    expect(short).toMatchObject({
      expectedAmount: '500000.00',
      acceptedAmount: '300000.00',
      shortAmount: '200000.00',
      cashierNote: 'Kam chiqdi',
      answer: null,
    });
    expect(short.handedOverAt).not.toBeNull();
    expect(sent()).toContainEqual(['cash_handover_short', driver.userId]);
    const row = await ds
      .getRepository(CashHandoverShort)
      .findOneByOrFail({ id: short.id });
    expect(row.paymentId).toBe(paid.id);
  });

  it('javob berilmagan pul «Topshirdim»ga kirmaydi, rozi bo‘lsa kiradi', async () => {
    const { short } = await shortOf200();
    await expect(handover.handOver(driver, 200_000)).rejects.toThrow(
      'Topshiriladigan naqd pul yo‘q',
    );
    await expect(
      handover.answer(short.id, { answer: 'agreed' }, other),
    ).rejects.toThrow('sizga tegishli emas');
    await handover.answer(short.id, { answer: 'agreed' }, driver);
    await expect(
      handover.answer(short.id, { answer: 'disputed' }, driver),
    ).rejects.toThrow('allaqachon javob');
    await handover.handOver(driver, 200_000);
  });

  it('rozi emas → rahbar «kassada» deydi: pul kassir qabul qilguncha qimirlamaydi', async () => {
    const { short, rest } = await shortOf200();
    await expect(
      handover.decide(short.id, { holder: 'cashier' }, admin),
    ).rejects.toThrow('e’tiroz bildirmagan');
    const before = await ledgerState();
    deliver.mockClear();
    await handover.answer(
      short.id,
      { answer: 'disputed', note: 'Birga sanadik' },
      driver,
    );
    expect(sent()).toEqual([
      ['cash_handover_disputed', admin.userId],
      ['cash_handover_disputed_cashier', cashier.userId],
    ]);
    deliver.mockClear();
    await handover.decide(short.id, { holder: 'cashier' }, admin);
    expect(sent()).toEqual([
      ['cash_handover_decided_accept', cashier.userId],
      ['cash_handover_decided_with_cashier', driver.userId],
    ]);
    expect(await ledgerState()).toEqual(before);
    await expect(
      handover.decide(short.id, { holder: 'worker' }, admin),
    ).rejects.toThrow('allaqachon hal qilingan');
    // Xodimdan endi so'ralmaydi.
    await expect(handover.handOver(driver, 200_000)).rejects.toThrow();

    await payments.confirmHandover(rest.id, cashier);
    expect((await ledgerState()).cash).toBe(500_000);
    expect(await mine()).toHaveLength(0);
    const row = await ds
      .getRepository(CashHandoverShort)
      .findOneByOrFail({ id: short.id });
    expect(row.closedAt).not.toBeNull();
    expect(row.answerNote).toBe('Birga sanadik');
  });

  it('rahbar «xodimda» deydi: pul yana topshiriladi', async () => {
    const { short } = await shortOf200();
    await handover.answer(short.id, { answer: 'disputed' }, driver);
    await handover.decide(short.id, { holder: 'worker' }, admin);
    await handover.handOver(driver, 200_000);
  });

  it('qoldiq yana kam qabul qilinsa — eskisi yopiladi, yangi savol ochiladi', async () => {
    const { short, rest } = await shortOf200();
    await payments.confirmHandover(rest.id, cashier, 50_000, 'Yana kam');
    const [left] = await mine();
    expect(left.short).toMatchObject({
      shortAmount: '150000.00',
      answer: null,
    });
    expect(left.short!.id).not.toBe(short.id);
    await expect(
      handover.answer(short.id, { answer: 'agreed' }, driver),
    ).rejects.toThrow('qabul qilib bo‘lgan');
  });

  it('bahsli avans qoldig‘ini yig‘gan odam bekor qilib yo‘qota olmaydi', async () => {
    const p = await collect(500_000, { type: PaymentType.ADVANCE });
    await payments.confirmHandover(p.id, cashier, 300_000, 'Kam');
    const [rest] = await mine();
    await expect(payments.cancelAdvance(rest.id, driver)).rejects.toThrow(
      'o‘zgartirib bo‘lmaydi',
    );
  });

  it('buyurtma bo‘linsa ajralgan qism ham bahsli qoladi', async () => {
    const { rest, short } = await shortOf200();
    await handover.answer(short.id, { answer: 'disputed' }, driver);
    const parent = rest.order;
    await ds.getRepository(Order).update(parent.id, {
      totalAmount: '100000.00',
      paidAmount: '200000.00',
    });
    await ds
      .getRepository(Payment)
      .delete({ orderId: parent.id, status: PaymentStatus.COMPLETED });
    const child = await ds.getRepository(Order).save(
      ds.getRepository(Order).create({
        companyId: COMPANY,
        orderNumber: 9_999,
        customerId: CUSTOMER,
        status: OrderLifecycleStatus.COMPLETED,
        totalAmount: '100000.00',
        paidAmount: '0.00',
      }),
    );
    await ds.transaction((m) =>
      splitOrderPayments(m, {
        companyId: COMPANY,
        parentId: parent.id,
        childId: child.id,
        coverFirst: 'parent',
      }),
    );
    const rows = await mine();
    expect(
      rows.map((r) => [r.amount, r.short?.shortAmount, r.short?.answer]),
    ).toEqual([
      ['100000.00', '100000.00', 'disputed'],
      ['100000.00', '100000.00', 'disputed'],
    ]);
  });

  it('ochiq topshirish va bahs kunni yopishni to‘xtatmaydi', async () => {
    const { short } = await shortOf200();
    await handover.answer(short.id, { answer: 'disputed' }, driver);
    await collect(70_000);
    await handover.handOver(driver, 70_000);
    const date = businessDayKeyOf(new Date());
    const state = await close.get({ date }, cashier);
    expect(Number(state.netCashExpected)).toBe(300_000);
    expect(state.canClose).toBe(true);
  });
});

it('migratsiya entity bilan bir xil sxema yaratadi', async () => {
  // Lokal `synchronize` unutilgan ustunni yashiradi, productionda faqat migratsiya ishlaydi.
  const runner = ds.createQueryRunner();
  const migration = new CashHandoverEvidence1801200000000();
  await migration.down(runner);
  await migration.up(runner);
  await runner.release();
  const { upQueries } = await ds.driver.createSchemaBuilder().log();
  expect(
    upQueries
      .map((q) => q.query)
      // Chet kalitlar nomi TypeORM hash'i bilan farq qiladi — tuzilma bir xil.
      .filter((q) => /cash_handover_shorts|handed_over_at/.test(q))
      .filter((q) => !/FOREIGN KEY|DROP CONSTRAINT/.test(q)),
  ).toEqual([]);
});
