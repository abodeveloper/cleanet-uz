import { join } from 'path';
import { DataSource, EntityManager, In, QueryRunner } from 'typeorm';
import { BadRequestException } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { splitOrderPayments } from './split-order-payments';
import { WaiverRequestsService } from './waiver-requests.service';
import { LedgerService } from '../ledger/ledger.service';
import { FinancialAuditService } from '../../common/services/financial-audit.service';
import { FinancialAuditLog } from '../../entities/financial-audit-log.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import {
  LedgerAccount,
  OrderLifecycleStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  UserRole,
} from '../../common/enums';
import { HandoverDisputeReason } from '../../common/settings/handover-dispute';
import { AuthUser } from '../../common/interfaces/auth.interface';

/**
 * `refundPayment` — to'lovni qaytarish (to'liq/qisman/pending) va defter bilan
 * muvofiqligi uchun integration testlar. Alohida test bazasi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  // Har int-testning O'Z bazasi: hammasi `dropSchema` bilan ishlaydi va bitta
  // bazani ulashganda parallel yugurishda bir-birining sxemasini o'chirardi.
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_refund`,
};

const COMPANY = '11111111-1111-1111-1111-111111111111';
const CASHIER_ID = '33333333-3333-3333-3333-333333333333';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';

const cashier: AuthUser = {
  sub: CASHIER_ID,
  userId: CASHIER_ID,
  companyId: COMPANY,
  role: UserRole.CASHIER,
  fullName: 'Kassir',
};

let ds: DataSource;
let service: PaymentsService;
let ledger: LedgerService;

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
  if (exists.length === 0) {
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  }
  await admin.destroy();
}

let orderSeq = 100;
async function makeOrder(total: number, paid: number): Promise<Order> {
  return ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      companyId: COMPANY,
      orderNumber: orderSeq++,
      customerId: CUSTOMER,
      status: OrderLifecycleStatus.COMPLETED,
      totalAmount: total.toFixed(2),
      paidAmount: paid.toFixed(2),
      completedAt: new Date(),
      deliveredAt: new Date(),
    }),
  );
}

async function makePayment(
  order: Order,
  amount: number,
  status: PaymentStatus,
): Promise<Payment> {
  return ds.getRepository(Payment).save(
    ds.getRepository(Payment).create({
      companyId: COMPANY,
      orderId: order.id,
      amount: amount.toFixed(2),
      paymentMethod: PaymentMethod.CASH,
      status,
      type: PaymentType.ORDER,
      confirmedById: status === PaymentStatus.COMPLETED ? CASHIER_ID : null,
      confirmedAt: status === PaymentStatus.COMPLETED ? new Date() : null,
      recordedById: CASHIER_ID,
    }),
  );
}

function bal(
  rows: { account: LedgerAccount; balance: string }[],
  account: LedgerAccount,
): number {
  return Number(rows.find((r) => r.account === account)?.balance ?? 0);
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
  const activityStub = { log: jest.fn().mockResolvedValue(undefined) } as any;

  ledger = new LedgerService(
    ds.getRepository(LedgerEntry),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds.getRepository(EmployeePayment),
    ds.getRepository(PayrollAdjustment),
    tenantStub,
    ds,
  );

  const audit = new FinancialAuditService(
    ds.getRepository(FinancialAuditLog),
    tenantStub,
  );

  service = new PaymentsService(
    ds.getRepository(Payment),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    ds.getRepository('OrderItem') as any,
    ds.getRepository(Company),
    tenantStub,
    ds,
    activityStub,
    { freezeOrderDeliveryPercent: async () => undefined } as any,
    ledger,
    audit,
    { record: async () => undefined } as any,
    waiverRequestsStub(activityStub),
    { can: async () => true } as any,
    {
      provider: async () => null,
    } as any,
    { get: () => null } as any,
    // Topshirish dalillari: o'z testida (`cash-handover.int.spec.ts`).
    {
      closeShort: async () => undefined,
      recordShort: async () => null,
      withShorts: async (rows: unknown[]) => rows,
      assertEditable: async () => undefined,
    } as any,
  );

  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({ id: COMPANY, name: 'Test' }),
  );
  await ds.getRepository(User).save(
    ds.getRepository(User).create({
      id: CASHIER_ID,
      companyId: COMPANY,
      fullName: 'Kassir',
      phone: '+998900000001',
      passwordHash: 'x',
      role: UserRole.CASHIER,
    }),
  );
  await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      id: CUSTOMER,
      companyId: COMPANY,
      fullName: 'Mijoz',
      phoneNumber: '+998911111111',
    }),
  );
}, 60000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

/**
 * `WaiverRequestsService` stubi.
 *
 * Sof (bazaga tegmaydigan) metodlar HAQIQIY implementatsiyadan olinadi —
 * qo'lda nusxa ko'chirilsa stub servisdan ajralib qolardi va test
 * ishlab turgan kodni emas, o'zining eski nusxasini sinardi. Ular
 * bir-birini `this` orqali chaqirgani uchun bitta obyektda turishi shart.
 */
function waiverRequestsStub(activityLogService: any): any {
  const proto = WaiverRequestsService.prototype as any;
  return {
    activityLogService,
    sumPendingForOrder: async () => 0,
    orderRemainingBalance: (order: {
      totalAmount: string;
      paidAmount: string;
      waivedAmount?: string;
    }) =>
      Math.max(
        0,
        Number(order.totalAmount) -
          Number(order.paidAmount) -
          Number(order.waivedAmount ?? 0),
      ),
    processWaiver: async () => undefined,
    autoLimit: proto.autoLimit,
    recomputeCustomerDebtSql: proto.recomputeCustomerDebtSql,
    resolveRepayWaiverComment: proto.resolveRepayWaiverComment,
    resolveWaiverComment: proto.resolveWaiverComment,
    // Buyurtmaga `waivedAmount` yozadi — testning asosiy tekshiruvi shu,
    // shuning uchun bu ham haqiqiy metod (jurnal stub orqali ketadi).
    recordRepayWaiver: proto.recordRepayWaiver,
  };
}

describe('refundPayment', () => {
  it('to\'liq qaytarish: yozuv REFUNDED, paidAmount 0, defter net 0', async () => {
    const order = await makeOrder(100000, 100000);
    const p = await makePayment(order, 100000, PaymentStatus.COMPLETED);
    await ledger.rebuild();

    await service.refundPayment(p.id, { reason: 'Bekor qilindi' }, cashier);

    const refreshed = await ds.getRepository(Payment).findOneByOrFail({ id: p.id });
    expect(refreshed.status).toBe(PaymentStatus.REFUNDED);
    const updatedOrder = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: order.id });
    expect(Number(updatedOrder.paidAmount)).toBe(0);

    // Jonli defter (rebuild'siz): teskari yozuv shu to'lov bo'yicha net 0.
    const live = await ledger.getBalances();
    expect(bal(live, LedgerAccount.REVENUE)).toBe(0);
    expect(bal(live, LedgerAccount.CASH)).toBe(0);

    // Rebuild ham bir xil natija beradi (REFUNDED → derive null).
    const { reconcile } = await ledger.rebuild();
    expect(reconcile.ok).toBe(true);
    const b = await ledger.getBalances();
    expect(bal(b, LedgerAccount.REVENUE)).toBe(0);
    expect(bal(b, LedgerAccount.CASH)).toBe(0);

    // Audit: refund izi yozilgan.
    const audits = await ds.getRepository(FinancialAuditLog).find({
      where: { entityId: p.id },
    });
    expect(audits.some((a) => a.action === 'refund')).toBe(true);
  });

  it('yagona buyumi topilmay bekor bo\'lgan buyurtmada ham pul qaytadi', async () => {
    // Tizim o'zi bekor qilganda pul hali kassada: ekran «kassir qaytarsin»
    // deydi, demak bekor holat qaytarishni to'smasligi SHART.
    const order = await makeOrder(100000, 40000);
    const p = await makePayment(order, 40000, PaymentStatus.COMPLETED);
    await ds
      .getRepository(Order)
      .update(
        { id: order.id },
        { status: OrderLifecycleStatus.CANCELLED, totalAmount: '0.00' },
      );

    await service.refundPayment(p.id, { reason: 'Gilam topilmadi' }, cashier);

    const after = await ds.getRepository(Order).findOneByOrFail({ id: order.id });
    expect(Number(after.paidAmount)).toBe(0);
    expect(after.status).toBe(OrderLifecycleStatus.CANCELLED);
  });

  it('qisman qaytarish: asl yozuv kamayadi, defter kamaytirilgan summani ko\'rsatadi', async () => {
    const order = await makeOrder(100000, 100000);
    const p = await makePayment(order, 100000, PaymentStatus.COMPLETED);
    await ledger.rebuild();

    await service.refundPayment(p.id, { amount: 30000, reason: 'Qisman' }, cashier);

    const refreshed = await ds.getRepository(Payment).findOneByOrFail({ id: p.id });
    expect(refreshed.status).toBe(PaymentStatus.COMPLETED);
    expect(Number(refreshed.amount)).toBe(70000);
    const updatedOrder = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: order.id });
    expect(Number(updatedOrder.paidAmount)).toBe(70000);

    const { reconcile } = await ledger.rebuild();
    expect(reconcile.ok).toBe(true);
  });

  it('pending to\'lovni qisman qaytarib bo\'lmaydi', async () => {
    const order = await makeOrder(50000, 50000);
    const p = await makePayment(order, 50000, PaymentStatus.PENDING);
    await expect(
      service.refundPayment(p.id, { amount: 10000, reason: 'x' }, cashier),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('summa to\'lovdan oshsa rad etadi', async () => {
    const order = await makeOrder(20000, 20000);
    const p = await makePayment(order, 20000, PaymentStatus.COMPLETED);
    await expect(
      service.refundPayment(p.id, { amount: 25000, reason: 'x' }, cashier),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('sababsiz qaytarishni rad etadi', async () => {
    const order = await makeOrder(20000, 20000);
    const p = await makePayment(order, 20000, PaymentStatus.COMPLETED);
    await expect(
      service.refundPayment(p.id, { reason: '  ' }, cashier),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

/**
 * Buyurtma bo'linganda avans: pul ikki marta so'ralmasin, defterda esa bir so'm
 * ham qimirlamasin (kun, kassa, aylanma o'sha).
 */
describe('splitOrderPayments', () => {
  const rows = (id: string) =>
    ds.getRepository(LedgerEntry).find({ where: { refId: id } });

  async function split(
    total: [number, number],
    advances: [number, PaymentStatus][],
    coverFirst: 'parent' | 'child',
  ) {
    const paid = advances.reduce((s, [a]) => s + a, 0);
    const parent = await makeOrder(total[0], paid);
    const child = await makeOrder(total[1], 0);
    const pays: Payment[] = [];
    for (const [amount, status] of advances) {
      const p = await makePayment(parent, amount, status);
      if (status === PaymentStatus.COMPLETED) {
        const posting = LedgerService.deriveFromPayment(p);
        await ledger.postSource(ds.manager, posting, { createdById: CASHIER_ID });
      }
      pays.push(p);
    }
    const before = await ledger.getBalances();
    const moved = await ds.transaction((m) =>
      splitOrderPayments(m, {
        companyId: COMPANY,
        parentId: parent.id,
        childId: child.id,
        coverFirst,
      }),
    );
    expect(await ledger.getBalances()).toEqual(before);
    const read = async (id: string) => ({
      paid: Number(
        (await ds.getRepository(Order).findOneByOrFail({ id })).paidAmount,
      ),
      payments: (
        await ds.getRepository(Payment).find({ where: { orderId: id } })
      )
        .map((p) => Number(p.amount))
        .sort((a, b) => a - b),
    });
    return {
      moved,
      parent: await read(parent.id),
      child: await read(child.id),
      childId: child.id,
      pays,
    };
  }

  it('kassadagi avans: avval ajratilgan qism qoplanadi, defter ham bo‘linadi', async () => {
    const r = await split(
      [60_000, 90_000],
      [[100_000, PaymentStatus.COMPLETED]],
      'child',
    );
    expect(r.moved).toBe(90_000);
    expect(r.parent).toEqual({ paid: 10_000, payments: [10_000] });
    expect(r.child).toEqual({ paid: 90_000, payments: [90_000] });
    const twin = await ds
      .getRepository(Payment)
      .findOneByOrFail({ orderId: r.childId });
    const [oldRows, newRows] = [await rows(r.pays[0].id), await rows(twin.id)];
    expect(oldRows).toHaveLength(2);
    expect(newRows).toHaveLength(2);
    expect(newRows[0].occurredAt).toEqual(oldRows[0].occurredAt);
    expect(newRows.map((x) => x.placeId).sort()).toEqual(
      oldRows.map((x) => x.placeId).sort(),
    );
  });

  it('eshikda bir qismi qaytarilsa: topshirilgani avval qoplanadi, faqat ortig‘i o‘tadi', async () => {
    const r = await split(
      [60_000, 90_000],
      [[100_000, PaymentStatus.PENDING]],
      'parent',
    );
    expect(r.parent).toEqual({ paid: 60_000, payments: [60_000] });
    expect(r.child).toEqual({ paid: 40_000, payments: [40_000] });
  });

  it('butunligicha sig‘adigan to‘lov bo‘linmaydi', async () => {
    const r = await split(
      [60_000, 50_000],
      [
        [30_000, PaymentStatus.COMPLETED],
        [50_000, PaymentStatus.PENDING],
      ],
      'child',
    );
    expect(r.child).toEqual({ paid: 50_000, payments: [20_000, 30_000] });
    expect(r.parent).toEqual({ paid: 30_000, payments: [30_000] });
  });

  it('avans yo‘q — hech narsa o‘zgarmaydi', async () => {
    const r = await split([60_000, 90_000], [], 'child');
    expect(r.moved).toBe(0);
  });
});

/**
 * Ikki kassir bir vaqtda (2026-12-29). Birinchi tranzaksiya buyurtmani ushlab
 * turadi, ikkinchi amal o'shani kutadi — navbati kelganda YANGI holatni
 * ko'rishi shart, qulfdan oldin o'qilganini emas.
 */
describe('bir vaqtdagi pul amallari', () => {
  /** `first` commit bo'lguncha `second` kutadi — ikkinchisi qulfda turganda. */
  async function overlap(
    orderId: string,
    first: (m: EntityManager) => Promise<void>,
    second: () => Promise<unknown>,
  ) {
    const runner = ds.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    let waiting: Promise<unknown>;
    try {
      await runner.query(
        'SELECT 1 FROM orders WHERE id = $1 FOR NO KEY UPDATE',
        [orderId],
      );
      waiting = second();
      waiting.catch(() => undefined);
      await untilBlocked(runner);
      await first(runner.manager);
      await runner.commitTransaction();
    } finally {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      await runner.release();
    }
    return waiting;
  }

  /**
   * Ikkinchi ulanish chindan qulfda turganini Postgres'ning o'zidan so'raydi.
   * So'rov ALOHIDA ulanishdan: `pg_stat_activity` tranzaksiya ichida birinchi
   * o'qilgan holida qotadi va keyin paydo bo'lgan kutishni ko'rsatmaydi.
   */
  async function untilBlocked(runner: QueryRunner) {
    const [me] = (await runner.query('SELECT pg_backend_pid() AS pid')) as {
      pid: number;
    }[];
    for (let i = 0; i < 1000; i++) {
      const [row] = (await ds.query(
        `SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE $1::int = ANY(pg_blocking_pids(pid))`,
        [me.pid],
      )) as { n: number }[];
      if (row.n > 0) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error('Ikkinchi amal qulfni kutmadi');
  }

  const cashOf = async (paymentIds: string[]) => {
    const rows = (await ds.query(
      `SELECT COALESCE(SUM(debit - credit), 0) AS s FROM ledger_entries
        WHERE account = 'cash' AND ref_type = 'payment' AND ref_id = ANY($1)`,
      [paymentIds],
    )) as { s: string }[];
    return Number(rows[0].s);
  };

  it('qabul qilinayotgan pul qaytarilsa kassada qolib ketmaydi', async () => {
    const order = await makeOrder(300000, 300000);
    const p = await makePayment(order, 300000, PaymentStatus.PENDING);
    await overlap(
      order.id,
      async (m) => {
        await m.update(
          Payment,
          { id: p.id },
          {
            status: PaymentStatus.COMPLETED,
            confirmedAt: new Date(),
            confirmedById: CASHIER_ID,
          },
        );
        const done = await m.findOneByOrFail(Payment, { id: p.id });
        await ledger.postSource(m, LedgerService.deriveFromPayment(done), {
          createdById: CASHIER_ID,
        });
      },
      () => service.refundPayment(p.id, { reason: 'Bekor' }, cashier),
    );
    const after = await ds.getRepository(Order).findOneByOrFail({ id: order.id });
    expect(Number(after.paidAmount)).toBe(0);
    expect(await cashOf([p.id])).toBe(0);
  });

  it('qaytarish paytida olingan boshqa to\'lov yo\'qolmaydi', async () => {
    const order = await makeOrder(500000, 200000);
    const p = await makePayment(order, 200000, PaymentStatus.COMPLETED);
    await overlap(
      order.id,
      async (m) => {
        await m.update(Order, { id: order.id }, { paidAmount: '300000.00' });
      },
      () => service.refundPayment(p.id, { reason: 'Bekor' }, cashier),
    );
    const after = await ds.getRepository(Order).findOneByOrFail({ id: order.id });
    expect(Number(after.paidAmount)).toBe(100000);
  });

  it('ommaviy qabul kutish paytida o\'zgargan summani oladi', async () => {
    const order = await makeOrder(300000, 300000);
    const p = await makePayment(order, 300000, PaymentStatus.PENDING);
    await ds.getRepository(Payment).update({ id: p.id }, { collectedById: CASHIER_ID });
    await overlap(
      order.id,
      async (m) => {
        await m.update(Payment, { id: p.id }, { amount: '100000.00' });
        await m.update(Order, { id: order.id }, { paidAmount: '100000.00' });
      },
      () => service.confirmDriverHandover(CASHIER_ID, cashier),
    );
    expect(await cashOf([p.id])).toBe(100000);
    const after = await ds.getRepository(Order).findOneByOrFail({ id: order.id });
    expect(Number(after.paidAmount)).toBe(100000);
  });

  it('mijozning ikki buyurtmasi birga yopilsa qarz to\'liq', async () => {
    const mijoz = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Ikki buyurtmali',
        phoneNumber: '+998922222222',
      }),
    );
    const orders: Order[] = [];
    for (const total of [100000, 300000]) {
      const o = await makeOrder(total, 0);
      await ds.getRepository(Order).update(
        { id: o.id },
        { customerId: mijoz.id, status: OrderLifecycleStatus.OUT_FOR_DELIVERY },
      );
      orders.push(await ds.getRepository(Order).findOneByOrFail({ id: o.id }));
    }
    // Birinchi yopish commit bo'lmay turib ikkinchisi yig'indini hisoblaydi.
    const runner = ds.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    let second: Promise<unknown>;
    try {
      await service.closeAndRecordDebt(runner.manager, orders[0], cashier);
      second = ds.transaction((m) =>
        service.closeAndRecordDebt(m, orders[1], cashier),
      );
      second.catch(() => undefined);
      await untilBlocked(runner);
      await runner.commitTransaction();
    } finally {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      await runner.release();
    }
    await second;
    const after = await ds.getRepository(Customer).findOneByOrFail({ id: mijoz.id });
    expect(Number(after.debtBalance)).toBe(400000);
  });
});

describe('kassirning to\'g\'ridan-to\'g\'ri to\'lov yozuvi', () => {
  const pay = (orderId: string, amount: number) =>
    service.create({ orderId, amount, paymentMethod: PaymentMethod.CASH }, cashier);

  it('qoldiqdan ortig\'i rad etiladi va hech narsa yozilmaydi', async () => {
    const order = await makeOrder(500000, 100000);
    await expect(pay(order.id, 900000)).rejects.toBeInstanceOf(BadRequestException);
    const after = await ds.getRepository(Order).findOneByOrFail({ id: order.id });
    expect(Number(after.paidAmount)).toBe(100000);
    expect(await ds.getRepository(Payment).countBy({ orderId: order.id })).toBe(0);
  });

  it('yopilgan buyurtmaga to\'lov mijoz qarzini kamaytiradi', async () => {
    const mijoz = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Qarzdor',
        phoneNumber: '+998933333333',
        debtBalance: '500000.00',
      }),
    );
    const order = await makeOrder(500000, 0);
    await ds.getRepository(Order).update(
      { id: order.id },
      { customerId: mijoz.id, status: OrderLifecycleStatus.COMPLETED },
    );
    await pay(order.id, 200000);
    const debt = async () =>
      Number((await ds.getRepository(Customer).findOneByOrFail({ id: mijoz.id })).debtBalance);
    expect(await debt()).toBe(300000);
    await pay(order.id, 300000);
    expect(await debt()).toBe(0);
  });

  it('narxi hali noma\'lum buyurtmaga avans erkin, bekor qilinganiga — yo\'q', async () => {
    const open = await makeOrder(0, 0);
    await pay(open.id, 50000);
    const cancelled = await makeOrder(100000, 0);
    await ds
      .getRepository(Order)
      .update({ id: cancelled.id }, { status: OrderLifecycleStatus.CANCELLED });
    await expect(pay(cancelled.id, 1000)).rejects.toBeInstanceOf(BadRequestException);
  });
});

/**
 * «Qayta hisoblash» faqat BUZILGAN manbani qayta yozadi: qaytarilgan pulning
 * «olindi» va «qaytarildi» kunlari yo'qolsa, yopilgan kunlarning boshidagi
 * qoldiq orqadan o'zgarardi.
 */
describe('daftarni qayta qurish tarixni saqlaydi', () => {
  const DAY = 86_400_000;
  const old = () => new Date(Date.now() - 3 * DAY);
  const dayAfter = () => new Date(Date.now() - 2 * DAY);
  const cashThen = () =>
    ledger.accountBalanceAsOf(LedgerAccount.CASH, dayAfter());
  const entries = (refId: string) =>
    ds.getRepository(LedgerEntry).find({ where: { refId } });

  async function oldPayment(amount: number): Promise<Payment> {
    const order = await makeOrder(amount, amount);
    const p = await makePayment(order, amount, PaymentStatus.COMPLETED);
    p.confirmedAt = old();
    await ds.getRepository(Payment).save(p);
    await ds.transaction((m) =>
      ledger.postSource(m, LedgerService.deriveFromPayment(p), {
        companyId: COMPANY,
        createdById: CASHIER_ID,
      }),
    );
    return p;
  }

  beforeAll(async () => {
    await ledger.rebuild();
  });

  it("qaytarilgan to'lov o'z kunida ham, qaytarilgan kunda ham turadi", async () => {
    const base = await cashThen();
    const full = await oldPayment(300_000);
    const part = await oldPayment(50_000);
    await service.refundPayment(full.id, { reason: 'x' }, cashier);
    await service.refundPayment(
      part.id,
      { amount: 20_000, reason: 'x' },
      cashier,
    );
    expect(await cashThen()).toBe(base + 350_000);
    const now = bal(await ledger.getBalances(), LedgerAccount.CASH);

    const { inserted, reconcile } = await ledger.rebuild();

    expect(inserted).toBe(0);
    expect(reconcile.ok).toBe(true);
    expect(await cashThen()).toBe(base + 350_000);
    expect(bal(await ledger.getBalances(), LedgerAccount.CASH)).toBe(now);
  });

  it("buzilgan, yo'qolgan va egasiz yozuvlar to'g'rilanadi", async () => {
    const wrong = await oldPayment(10_000);
    const lost = await oldPayment(20_000);
    const moved = await oldPayment(30_000);
    const before = await ledger.getBalances();
    const then = await cashThen();
    const repo = ds.getRepository(LedgerEntry);
    await repo.update(
      { refId: wrong.id, account: LedgerAccount.CASH },
      { debit: '99.00' },
    );
    await repo.delete({ refId: lost.id });
    await repo.update({ refId: moved.id }, { occurredAt: new Date() });
    // Manbasi o'chirilgan, lekin daftarda pul bo'lib qolgan yozuv.
    const ghost = await oldPayment(40_000);
    await ds.getRepository(Payment).delete({ id: ghost.id });

    const { reconcile } = await ledger.rebuild();

    expect(reconcile.ok).toBe(true);
    expect(await ledger.getBalances()).toEqual(before);
    expect(await cashThen()).toBe(then);
    expect(await entries(ghost.id)).toHaveLength(0);
  });

  it('ikki marta birdan bosilsa yozuv ikkilanmaydi', async () => {
    const p = await oldPayment(15_000);
    await ds.getRepository(LedgerEntry).delete({ refId: p.id });
    await Promise.all([ledger.rebuild(), ledger.rebuild()]);
    expect(await entries(p.id)).toHaveLength(2);
  });
});

/**
 * Xodimdan undirilgan Click farqi mijozga ham qarz bo'lib yozilmasin: qarzdorlar
 * ro'yxati ochilganda `paidAmount` to'lovlar yig'indisiga tenglashtirilardi,
 * undirilgan qism esa to'lov emas, jarima.
 */
describe('Click farqi xodimdan undirildi, naqd qismi hali topshirilmagan', () => {
  const DRIVER = '44444444-4444-4444-4444-444444444444';
  let orderId: string;
  let cashPart: Payment;

  const paidAmount = async () =>
    Number(
      (await ds.getRepository(Order).findOneByOrFail({ id: orderId }))
        .paidAmount,
    );
  const debt = async () =>
    Number(
      (await ds.getRepository(Customer).findOneByOrFail({ id: CUSTOMER }))
        .debtBalance,
    );

  async function mixedOrder(reason: HandoverDisputeReason) {
    const order = await makeOrder(150_000, 150_000);
    orderId = order.id;
    cashPart = await makePayment(order, 50_000, PaymentStatus.PENDING);
    const click = await makePayment(order, 100_000, PaymentStatus.PENDING);
    await ds
      .getRepository(Payment)
      .update(
        { id: In([cashPart.id, click.id]) },
        { collectedById: DRIVER },
      );
    await ds
      .getRepository(Payment)
      .update({ id: click.id }, { paymentMethod: PaymentMethod.CLICK });
    await service.resolveDigitalHandover(
      click.id,
      { verifiedAmount: 60_000, reason, note: 'chek soxta' },
      cashier,
    );
  }

  beforeAll(async () => {
    await ds.getRepository(User).save(
      ds.getRepository(User).create({
        id: DRIVER,
        companyId: COMPANY,
        fullName: 'Haydovchi',
        phone: '+998900000044',
        passwordHash: 'x',
        role: UserRole.DRIVER,
      }),
    );
  });

  it("firibgarlik: mijozga qarz yozilmaydi, naqd qabul qilingandan keyin ham", async () => {
    const before = await debt();
    await mixedOrder(HandoverDisputeReason.FRAUD);
    expect(await paidAmount()).toBe(150_000);
    await service.syncLegacyPendingCredits();
    expect(await paidAmount()).toBe(150_000);
    expect(await debt()).toBe(before);

    await service.confirmHandover(cashPart.id, cashier);
    await service.syncLegacyPendingCredits();
    expect(await paidAmount()).toBe(150_000);
    expect(await debt()).toBe(before);
  });

  it('jarima keyin bekor qilinsa ham mijoz qarzdor bo‘lib qolmaydi', async () => {
    const before = await debt();
    await mixedOrder(HandoverDisputeReason.FRAUD);
    await ds
      .getRepository(PayrollAdjustment)
      .update({ orderId }, { cancelledAt: new Date() });
    await service.syncLegacyPendingCredits();
    expect(await paidAmount()).toBe(150_000);
    expect(await debt()).toBe(before);
  });

  it('ilgari mijozga ham yozilib qolgan qarz ro‘yxat ochilganda o‘zi tuzaladi', async () => {
    const before = await debt();
    await mixedOrder(HandoverDisputeReason.FRAUD);
    await ds
      .getRepository(Order)
      .update({ id: orderId }, { paidAmount: '110000.00' });
    await service.syncLegacyPendingCredits();
    expect(await paidAmount()).toBe(150_000);
    expect(await debt()).toBe(before);
  });

  it("mijoz kam to'lagan bo'lsa — farq avvalgidek mijoz qarzi", async () => {
    const before = await debt();
    await mixedOrder(HandoverDisputeReason.UNDERPAID);
    await service.syncLegacyPendingCredits();
    expect(await paidAmount()).toBe(110_000);
    expect(await debt()).toBe(before + 40_000);
  });
});
