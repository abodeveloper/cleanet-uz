import { join } from 'path';
import { DataSource } from 'typeorm';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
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
  OrderLifecycleStatus,
  PaymentMethod,
  UserRole,
  WaiverType,
} from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';

/**
 * `repayDebt` — mijoz qarzini to'lash mantiqi (FIFO taqsimot, kechish, qayta
 * hisoblash) uchun integration testlar. Alohida `cleanet_erp_test` bazasiga
 * qarshi ishlaydi — real ma'lumotga tegmaydi.
 *
 * Postgres ishlab turishi kerak (docker-compose). Ulanish env orqali beriladi,
 * aks holda .env dagi lokal qiymatlarga tushadi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  // Har int-testning O'Z bazasi: hammasi `dropSchema` bilan ishlaydi va bitta
  // bazani ulashganda parallel yugurishda bir-birining sxemasini o'chirardi.
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_repay_debt`,
};

const COMPANY_A = '11111111-1111-1111-1111-111111111111';
const COMPANY_B = '22222222-2222-2222-2222-222222222222';

const CASHIER_ID = '33333333-3333-3333-3333-333333333333';
const cashier: AuthUser = {
  sub: CASHIER_ID,
  userId: CASHIER_ID,
  companyId: COMPANY_A,
  role: UserRole.CASHIER,
  fullName: 'Kassir',
};

let ds: DataSource;
let service: PaymentsService;
let logSpy: jest.Mock;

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

/** Bitta kompaniya, mijoz va yopilgan buyurtmalar seed qiladi. */
async function seed(opts: {
  companyId?: string;
  waiverMaxAmount?: number;
  waiverCommentThreshold?: number;
  customerDebt: number;
  orders: { total: number; paid?: number; waived?: number }[];
}) {
  const companyId = opts.companyId ?? COMPANY_A;

  // Kassir COMPANY_A da: Payment.recordedById/confirmedById → users FK uchun
  // korxona A va kassir foydalanuvchisi doim mavjud bo'lishi kerak.
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({
      id: COMPANY_A,
      name: 'Test A',
      waiverMaxAmount: String(
        companyId === COMPANY_A ? (opts.waiverMaxAmount ?? 5000) : 5000,
      ),
      waiverCommentThreshold: String(
        companyId === COMPANY_A ? (opts.waiverCommentThreshold ?? 5000) : 5000,
      ),
    }),
  );
  await ds.getRepository(User).save(
    ds.getRepository(User).create({
      id: CASHIER_ID,
      companyId: COMPANY_A,
      fullName: 'Kassir',
      phone: '+998900000001',
      passwordHash: 'x',
      role: UserRole.CASHIER,
    }),
  );

  // Maqsadli korxona A dan farq qilsa (tenant test), uni ham yaratamiz.
  if (companyId !== COMPANY_A) {
    await ds.getRepository(Company).save(
      ds.getRepository(Company).create({
        id: companyId,
        name: `Test ${companyId.slice(0, 4)}`,
        waiverMaxAmount: String(opts.waiverMaxAmount ?? 5000),
        waiverCommentThreshold: String(opts.waiverCommentThreshold ?? 5000),
      }),
    );
  }

  const customer = await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId,
      fullName: 'Mijoz',
      phoneNumber: '+998900000000',
      debtBalance: String(opts.customerDebt),
      debtDueAt: new Date('2026-01-01T00:00:00Z'),
    }),
  );

  let n = 1;
  const orders: Order[] = [];
  for (const o of opts.orders) {
    const order = await ds.getRepository(Order).save(
      ds.getRepository(Order).create({
        companyId,
        orderNumber: n++,
        customerId: customer.id,
        status: OrderLifecycleStatus.COMPLETED,
        totalAmount: o.total.toFixed(2),
        paidAmount: (o.paid ?? 0).toFixed(2),
        waivedAmount: (o.waived ?? 0).toFixed(2),
      }),
    );
    orders.push(order);
  }
  return { customer, orders };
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

  logSpy = jest.fn().mockResolvedValue(undefined);
  const tenantStub = { requireCompanyId: () => COMPANY_A } as any;
  const activityStub = { log: logSpy } as any;

  const ledgerService = new LedgerService(
    ds.getRepository(LedgerEntry),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds.getRepository(EmployeePayment),
    ds.getRepository(PayrollAdjustment),
    tenantStub,
    ds,
  );

  const auditService = new FinancialAuditService(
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
    ledgerService,
    auditService,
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
    // Topshirish dalillari: o'z testida (`cash-handover.int.spec.ts`).
    {
      closeShort: async () => undefined,
      recordShort: async () => null,
      withShorts: async (rows: unknown[]) => rows,
      assertEditable: async () => undefined,
    } as any,
  );
}, 60000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

afterEach(async () => {
  logSpy.mockClear();
  // FK bog'liqliklarini hisobga olib hammasini bir zarba bilan tozalaymiz.
  await ds.query(
    'TRUNCATE TABLE payments, orders, customers, users, companies RESTART IDENTITY CASCADE',
  );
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

describe('PaymentsService.repayDebt', () => {
  it("FIFO: to'lovni eng eski buyurtmadan boshlab taqsimlaydi", async () => {
    const { customer, orders } = await seed({
      customerDebt: 300,
      orders: [{ total: 100 }, { total: 100 }, { total: 100 }],
    });

    const res = await service.repayDebt(
      customer.id,
      { amount: 150, paymentMethod: PaymentMethod.CASH },
      cashier,
    );

    // 1-buyurtma to'liq (100), 2-buyurtma qisman (50), 3-tegilmagan.
    expect(res.allocations).toEqual([
      { orderId: orders[0].id, amount: '100.00' },
      { orderId: orders[1].id, amount: '50.00' },
    ]);
    expect(res.debtBalance).toBe('150.00');

    const o1 = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: orders[0].id });
    const o2 = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: orders[1].id });
    const o3 = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: orders[2].id });
    expect(o1.paidAmount).toBe('100.00');
    expect(o2.paidAmount).toBe('50.00');
    expect(o3.paidAmount).toBe('0.00');
  });

  it("to'liq to'lov qarzni nolga tushiradi va va'da sanasini tozalaydi", async () => {
    const { customer } = await seed({
      customerDebt: 200,
      orders: [{ total: 120 }, { total: 80 }],
    });

    const res = await service.repayDebt(
      customer.id,
      { amount: 200, paymentMethod: PaymentMethod.CASH },
      cashier,
    );

    expect(res.debtBalance).toBe('0.00');
    const fresh = await ds
      .getRepository(Customer)
      .findOneByOrFail({ id: customer.id });
    expect(fresh.debtBalance).toBe('0.00');
    expect(fresh.debtDueAt).toBeNull();
  });

  it("qarzdan ortiq to'lovni rad etadi", async () => {
    const { customer } = await seed({
      customerDebt: 100,
      orders: [{ total: 100 }],
    });

    await expect(
      service.repayDebt(
        customer.id,
        { amount: 150, paymentMethod: PaymentMethod.CASH },
        cashier,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('kechish (waiver) qarzni kamaytiradi', async () => {
    const { customer, orders } = await seed({
      customerDebt: 100,
      waiverMaxAmount: 5000,
      waiverCommentThreshold: 5000,
      orders: [{ total: 100 }],
    });

    const res = await service.repayDebt(
      customer.id,
      {
        amount: 60,
        waiveAmount: 40,
        waiveType: WaiverType.GOODWILL,
        paymentMethod: PaymentMethod.CASH,
      },
      cashier,
    );

    expect(res.paid).toBe('60.00');
    expect(res.waived).toBe('40.00');
    expect(res.debtBalance).toBe('0.00');

    const o1 = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: orders[0].id });
    expect(o1.paidAmount).toBe('60.00');
    expect(o1.waivedAmount).toBe('40.00');
  });

  it('kassir yoki admin bo\'lmagan rolni rad etadi', async () => {
    const { customer } = await seed({
      customerDebt: 100,
      orders: [{ total: 100 }],
    });

    const driver: AuthUser = { ...cashier, role: UserRole.DRIVER };
    await expect(
      service.repayDebt(
        customer.id,
        { amount: 50, paymentMethod: PaymentMethod.CASH },
        driver,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('boshqa kompaniya mijoziga tegmaydi (tenant izolyatsiya)', async () => {
    // Mijoz COMPANY_B da, lekin kassir COMPANY_A kontekstida ishlaydi.
    const { customer } = await seed({
      companyId: COMPANY_B,
      customerDebt: 100,
      orders: [{ total: 100 }],
    });

    await expect(
      service.repayDebt(
        customer.id,
        { amount: 50, paymentMethod: PaymentMethod.CASH },
        cashier,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("kop tiyinli summani to'g'ri taqsimlaydi (yaxlitlash)", async () => {
    const { customer, orders } = await seed({
      customerDebt: 100,
      orders: [{ total: 33.33 }, { total: 33.33 }, { total: 33.34 }],
    });

    const res = await service.repayDebt(
      customer.id,
      { amount: 50, paymentMethod: PaymentMethod.CASH },
      cashier,
    );

    expect(res.debtBalance).toBe('50.00');
    const o1 = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: orders[0].id });
    const o2 = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: orders[1].id });
    expect(o1.paidAmount).toBe('33.33');
    // 50 - 33.33 = 16.67 ikkinchi buyurtmaga
    expect(o2.paidAmount).toBe('16.67');
  });

  it("aralash to'lov (naqd + click) har bir usul bo'yicha FIFO taqsimlanadi", async () => {
    const { customer, orders } = await seed({
      customerDebt: 200,
      orders: [{ total: 120 }, { total: 80 }],
    });

    const res = await service.repayDebt(
      customer.id,
      {
        lines: [
          { paymentMethod: PaymentMethod.CASH, amount: 80 },
          // Click qatorida chek majburiy (`assertTenderLineReceipt`).
          { paymentMethod: PaymentMethod.CLICK, amount: 70, receiptUrl: '/uploads/chek.jpg' },
        ],
      },
      cashier,
    );

    expect(res.paid).toBe('150.00');
    expect(res.debtBalance).toBe('50.00');

    const payments = await ds.getRepository(Payment).find({
      where: [{ orderId: orders[0].id }, { orderId: orders[1].id }],
      order: { createdAt: 'ASC' },
    });
    // Har bir usul FIFO bo'yicha bir NECHA buyurtmaga bo'linadi, ya'ni
    // bitta usulda bir nechta qator bo'ladi: naqd 80 birinchi buyurtmaga,
    // click esa 40 + 30 bo'lib ikkalasiga. Shuning uchun `find` emas,
    // usul bo'yicha YIG'INDI tekshiriladi.
    const sumBy = (method: PaymentMethod) =>
      payments
        .filter((p) => p.paymentMethod === method)
        .reduce((total, p) => total + Number(p.amount), 0);

    expect(payments.length).toBeGreaterThanOrEqual(2);
    expect(sumBy(PaymentMethod.CASH)).toBe(80);
    expect(sumBy(PaymentMethod.CLICK)).toBe(70);

    const o1 = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: orders[0].id });
    const o2 = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: orders[1].id });
    expect(o1.paidAmount).toBe('120.00');
    expect(o2.paidAmount).toBe('30.00');
  });
});
