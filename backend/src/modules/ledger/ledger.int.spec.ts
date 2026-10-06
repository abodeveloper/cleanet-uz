import { randomUUID } from 'crypto';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { LedgerService } from './ledger.service';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import {
  ExpenseCategory,
  ExpensePaidBy,
  ExpenseStatus,
  LedgerAccount,
  LedgerEntryType,
  LedgerRefType,
  MoneyPlaceKind,
  OrderLifecycleStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  PayrollPaymentType,
  UserRole,
} from '../../common/enums';
import { PayrollAdjustmentType } from '../../entities/payroll-adjustment.entity';

/**
 * Buxgalteriya defteri (general ledger) — `deriveFrom*`, `rebuild`, `reconcile`
 * va `reverseByRef` invariantlari uchun integration testlar.
 *
 * Postgres ishlab turishi kerak (docker-compose); alohida test bazasi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  // Har int-testning O'Z bazasi: hammasi `dropSchema` bilan ishlaydi va bitta
  // bazani ulashganda parallel yugurishda bir-birining sxemasini o'chirardi.
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_ledger`,
};

const COMPANY = '11111111-1111-1111-1111-111111111111';
const WORKER = '44444444-4444-4444-4444-444444444444';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';
const ORDER = '66666666-6666-6666-6666-666666666666';

let ds: DataSource;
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

async function seedBase() {
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({ id: COMPANY, name: 'Test' }),
  );
  await ds.getRepository(User).save(
    ds.getRepository(User).create({
      id: WORKER,
      companyId: COMPANY,
      fullName: 'Ishchi',
      phone: '+998900000000',
      passwordHash: 'x',
      role: UserRole.WASHER,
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
  await ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      id: ORDER,
      companyId: COMPANY,
      orderNumber: 1,
      customerId: CUSTOMER,
      status: OrderLifecycleStatus.COMPLETED,
      totalAmount: '100000.00',
      paidAmount: '100000.00',
    }),
  );
}

async function payment(
  amount: number,
  method: PaymentMethod,
  status: PaymentStatus,
) {
  return ds.getRepository(Payment).save(
    ds.getRepository(Payment).create({
      companyId: COMPANY,
      orderId: ORDER,
      amount: amount.toFixed(2),
      paymentMethod: method,
      status,
      type: PaymentType.ORDER,
    }),
  );
}

async function expense(
  amount: number,
  category: ExpenseCategory,
  status: ExpenseStatus,
  paidBy: ExpensePaidBy,
) {
  return ds.getRepository(Expense).save(
    ds.getRepository(Expense).create({
      companyId: COMPANY,
      amount: amount.toFixed(2),
      category,
      status,
      paidBy,
      payerId: paidBy === ExpensePaidBy.EMPLOYEE ? WORKER : null,
      spentAt: new Date(),
    }),
  );
}

async function empPayment(amount: number, type: PayrollPaymentType) {
  return ds.getRepository(EmployeePayment).save(
    ds.getRepository(EmployeePayment).create({
      companyId: COMPANY,
      workerId: WORKER,
      amount: amount.toFixed(2),
      type,
      paidAt: new Date(),
    }),
  );
}

async function penalty(amount: number) {
  return ds.getRepository(PayrollAdjustment).save(
    ds.getRepository(PayrollAdjustment).create({
      companyId: COMPANY,
      workerId: WORKER,
      type: PayrollAdjustmentType.PENALTY,
      amount: amount.toFixed(2),
      recordedAt: new Date(),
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
  ledger = new LedgerService(
    ds.getRepository(LedgerEntry),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds.getRepository(EmployeePayment),
    ds.getRepository(PayrollAdjustment),
    tenantStub,
    ds,
  );

  await seedBase();
}, 60000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

describe('LedgerService rebuild + reconcile', () => {
  it('COMPLETED to\'lovlarni daromad va pul hisobiga yozadi', async () => {
    await payment(60000, PaymentMethod.CASH, PaymentStatus.COMPLETED);
    await payment(40000, PaymentMethod.CLICK, PaymentStatus.COMPLETED);
    // PENDING — defterга tushmasligi kerak (haydovchi hali topshirmagan).
    await payment(999, PaymentMethod.CASH, PaymentStatus.PENDING);

    const { reconcile } = await ledger.rebuild();
    const balances = await ledger.getBalances();

    expect(bal(balances, LedgerAccount.REVENUE)).toBe(100000);
    expect(bal(balances, LedgerAccount.CASH)).toBe(60000);
    expect(bal(balances, LedgerAccount.CLICK)).toBe(40000);
    expect(reconcile.ok).toBe(true);
  });

  it('chiqim, ish haqi va xodim to\'lovini to\'g\'ri hisoblaydi', async () => {
    // Kassa operatsion chiqimi — naqddan chiqadi.
    await expense(
      10000,
      ExpenseCategory.CHEMICALS,
      ExpenseStatus.APPROVED,
      ExpensePaidBy.COMPANY_CASH,
    );
    // Xodim cho'ntagidan — korxona xodimga qarzdor.
    await expense(
      5000,
      ExpenseCategory.FUEL,
      ExpenseStatus.APPROVED,
      ExpensePaidBy.EMPLOYEE,
    );
    // Ish haqi accrual (SALARY chiqimi).
    await expense(
      70000,
      ExpenseCategory.SALARY,
      ExpenseStatus.APPROVED,
      ExpensePaidBy.COMPANY_CASH,
    );
    // PENDING chiqim — defterга tushmaydi.
    await expense(
      12345,
      ExpenseCategory.RENT,
      ExpenseStatus.PENDING,
      ExpensePaidBy.COMPANY_CASH,
    );
    // Xodimga berilgan pul.
    await empPayment(30000, PayrollPaymentType.SETTLEMENT);
    // Jarima — majburiyatni kamaytiradi.
    await penalty(3000);

    const { reconcile } = await ledger.rebuild();
    const b = await ledger.getBalances();

    // CASH = 60000 (naqd to'lov) − 10000 (kassa chiqim) − 30000 (xodim to'lovi)
    expect(bal(b, LedgerAccount.CASH)).toBe(20000);
    // OPERATING_EXPENSE = 10000 + 5000
    expect(bal(b, LedgerAccount.OPERATING_EXPENSE)).toBe(15000);
    // SALARY_EXPENSE = 70000 − 3000 (jarima)
    expect(bal(b, LedgerAccount.SALARY_EXPENSE)).toBe(67000);
    // EMPLOYEE_PAYABLE = 70000 (accrual) + 5000 (cho'ntak) − 3000 (jarima) − 30000 (to'lov)
    expect(bal(b, LedgerAccount.EMPLOYEE_PAYABLE)).toBe(42000);
    expect(reconcile.ok).toBe(true);
  });

  it('rebuild idempotent — ikki marta chaqirilsa balans o\'zgarmaydi', async () => {
    const before = await ledger.getBalances();
    await ledger.rebuild();
    const after = await ledger.getBalances();
    expect(after).toEqual(before);
  });

  it('reverseByRef yozuvni to\'liq bekor qiladi (net 0)', async () => {
    // Oldingi testlarning Click to'lovlari bazada qoladi — mutlaq qiymat
    // emas, FARQ tekshiriladi (aks holda test tartibga bog'liq bo'lib qolardi).
    await ledger.rebuild();
    const base = bal(await ledger.getBalances(), LedgerAccount.CLICK);
    const p = await payment(25000, PaymentMethod.CLICK, PaymentStatus.COMPLETED);
    await ledger.rebuild();
    const withPayment = await ledger.getBalances();
    expect(bal(withPayment, LedgerAccount.CLICK)).toBe(base + 25000);

    await ds.transaction(async (manager) => {
      await ledger.reverseByRef(manager, 'payment' as any, p.id, {
        companyId: COMPANY,
      });
    });

    const after = await ledger.getBalances();
    // Teskari yozuvdan keyin click qoldig'i to'lovdan oldingi holatga qaytadi.
    expect(bal(after, LedgerAccount.CLICK)).toBe(base);
  });
});

describe('Inkassatsiya va opening balance', () => {
  it('inkassatsiya kassadan bankka ko\'chiradi', async () => {
    await ledger.rebuild();
    const before = await ledger.getBalances();
    const cashBefore = bal(before, LedgerAccount.CASH);
    const bankBefore = bal(before, LedgerAccount.BANK);

    await ledger.recordEncashment({ amount: 15000 });

    const after = await ledger.getBalances();
    expect(bal(after, LedgerAccount.CASH)).toBe(cashBefore - 15000);
    expect(bal(after, LedgerAccount.BANK)).toBe(bankBefore + 15000);
  });

  it('rebuild inkassatsiyani saqlaydi (manbasiz defter harakati)', async () => {
    const before = await ledger.getBalances();
    const bankBefore = bal(before, LedgerAccount.BANK);
    const cashBefore = bal(before, LedgerAccount.CASH);

    await ledger.rebuild();

    const after = await ledger.getBalances();
    expect(bal(after, LedgerAccount.BANK)).toBe(bankBefore);
    expect(bal(after, LedgerAccount.CASH)).toBe(cashBefore);
  });

  it('accountBalanceAsOf kelajak vaqtgacha to\'liq balansni beradi', async () => {
    const future = new Date(Date.now() + 3_600_000);
    const asOf = await ledger.accountBalanceAsOf(LedgerAccount.CASH, future, {
      inclusive: true,
    });
    const balances = await ledger.getBalances();
    expect(asOf).toBe(bal(balances, LedgerAccount.CASH));
  });
});

/**
 * Yopilgan kassa kuniga sanoqdan OLDINGI vaqt bilan naqd yozuv tushmasin.
 * Ilgari davr qulfi faqat eski, korxona bo'yicha yopishga qarardi: kecha
 * yozilgan chiqim bugun tasdiqlansa kechagi kunga tushar va bir xil pul
 * kecha kamomad, bugun ortiqcha bo'lib ikki marta sanalardi.
 */
describe('Yopilgan kassa kuni', () => {
  const PLACE = '77777777-7777-7777-7777-777777777777';
  // Kecha Toshkent vaqti bilan: 10:00 — harakat, 20:00 — sanoq, 21:00 — sanoqdan keyin.
  const yesterday = new Date(Date.now() - 24 * 3_600_000 + 5 * 3_600_000)
    .toISOString()
    .slice(0, 10);
  const at = (hh: number) => new Date(`${yesterday}T${String(hh).padStart(2, '0')}:00:00+05:00`);
  const posting = (occurredAt: Date, refType = LedgerRefType.EXPENSE) => ({
    entryType: LedgerEntryType.EXPENSE,
    refType,
    refId: randomUUID(),
    occurredAt,
    note: null,
    lines: [
      { account: LedgerAccount.OPERATING_EXPENSE, debit: 1000 },
      { account: LedgerAccount.CASH, credit: 1000, placeId: PLACE },
    ],
  });

  beforeAll(async () => {
    await ds.getRepository(MoneyPlace).save(
      ds.getRepository(MoneyPlace).create({
        id: PLACE,
        companyId: COMPANY,
        kind: MoneyPlaceKind.CASH_DRAWER,
        name: 'Ikkinchi stol',
        userId: null,
        archivedAt: null,
      }),
    );
    await ds.getRepository(CashCloseRecord).save(
      ds.getRepository(CashCloseRecord).create({
        companyId: COMPANY,
        placeId: PLACE,
        businessDate: yesterday,
        countedCash: '0.00',
        expectedCash: '0.00',
        difference: '0.00',
        closedAt: at(20),
      }),
    );
  });

  it('sanoqdan oldingi vaqtga naqd yozuv rad etiladi', async () => {
    await expect(ledger.post(ds.manager, posting(at(10)), { companyId: COMPANY })).rejects.toThrow(
      /kassa yopilgan/,
    );
  });

  it('sanoqdan keyingi harakat (o‘sha kun kechqurun) o‘tadi', async () => {
    await expect(
      ledger.post(ds.manager, posting(at(21)), { companyId: COMPANY }),
    ).resolves.toBeUndefined();
  });

  it('ruxsat berilgan yozuvlar o‘tadi: yopishning o‘zi va `allowClosedDay`', async () => {
    await expect(
      ledger.post(ds.manager, posting(at(10), LedgerRefType.CASH_CLOSE), { companyId: COMPANY }),
    ).resolves.toBeUndefined();
    await expect(
      ledger.post(ds.manager, posting(at(10)), { companyId: COMPANY, allowClosedDay: true }),
    ).resolves.toBeUndefined();
  });
});
