import { join } from 'path';
import { DataSource } from 'typeorm';
import { BadRequestException } from '@nestjs/common';
import { PaymentsService } from './payments.service';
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
      isCheckoutReady: async () => false,
      getConfigForCompany: async () => ({
        enabled: false,
        merchantId: null,
        serviceId: null,
        merchantUserId: null,
        secretKey: null,
      }),
    } as any,
    { get: () => null } as any,
    // Korxona muddatlari — bu to'plamda sinalmaydi, lekin konstruktor talab qiladi.
    { forCompanies: async () => new Map() } as any,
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
