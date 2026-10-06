import { randomUUID } from 'crypto';
import { join } from 'path';
import { DataSource } from 'typeorm';
import {
  ExpenseCategory,
  ExpenseStatus,
  MoneyPlaceKind,
  MoneyTransferStatus,
  OrderLifecycleStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { PeriodLockService } from '../../common/services/period-lock.service';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { User } from '../../entities/user.entity';
import { ExpensesService } from '../expenses/expenses.service';
import { CashCloseService } from '../reports/cash-close.service';
import { LedgerService } from './ledger.service';
import { MoneyPlaceResolver } from './money-place-resolver.service';
import { MoneyPlacesService } from './money-places.service';

/**
 * Kassa ssenariylari — HAQIQIY Postgres'da, servislarning o'zi bilan.
 * Audit va tuzatishlardan keyin qo'lda tekshirilishi kerak bo'lgan holatlar:
 * har biri «nima buzilgan edi» degan savolga javob beradi.
 *
 * Boshqa int-testlardan ALOHIDA baza: ular `dropSchema` bilan bitta
 * bazani ulashadi va parallel yugurganda bir-birini o'chiradi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: 'cleanet_erp_test_cash',
};

const COMPANY = '21111111-1111-4111-8111-111111111111';
const ADMIN = '22222222-2222-4222-8222-222222222222';
const CASHIER = '23333333-3333-4333-8333-333333333333';
const CASHIER2 = '24444444-4444-4444-8444-444444444444';
const OPERATOR = '27777777-7777-4777-8777-777777777777';
const CUSTOMER = '25555555-5555-4555-8555-555555555555';
const ORDER = '26666666-6666-4666-8666-666666666666';

const admin: AuthUser = { userId: ADMIN, role: UserRole.COMPANY_ADMIN } as AuthUser;
const cashier: AuthUser = { userId: CASHIER, role: UserRole.CASHIER } as AuthUser;
const operator: AuthUser = { userId: OPERATOR, role: UserRole.OPERATOR } as AuthUser;

const DAY = 24 * 60 * 60 * 1000;
const today = () => businessDayKeyOf(new Date());
const yesterday = () => businessDayKeyOf(new Date(Date.now() - DAY));
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+05:00`);

let ds: DataSource;
let ledger: LedgerService;
let resolver: MoneyPlaceResolver;
let money: MoneyPlacesService;
let cashClose: CashCloseService;
let expenses: ExpensesService;
let main: string;
let ownerCash: string;

async function ensureDatabase() {
  const root = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await root.initialize();
  const exists = await root.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB.database]);
  if (!exists.length) await root.query(`CREATE DATABASE "${DB.database}"`);
  await root.destroy();
}

/** Naqd to'lov: kassaga `confirmedBy` ning kassasi orqali tushadi. */
async function cashPayment(amount: number, confirmedAt: Date, by: string, keepPlace?: string) {
  const p = await ds.getRepository(Payment).save(
    ds.getRepository(Payment).create({
      // Kassa to'lovning O'ZIDA muhrlangan (`payments.cash_place_id`) — eski
      // yozuvlar shu bilan o'z joyida qoladi.
      ...(keepPlace ? { cashPlaceId: keepPlace } : {}),
      companyId: COMPANY,
      orderId: ORDER,
      amount: amount.toFixed(2),
      paymentMethod: PaymentMethod.CASH,
      status: PaymentStatus.COMPLETED,
      type: PaymentType.ORDER,
      confirmedById: by,
      confirmedAt,
    }),
  );
  await ds.transaction((m) =>
    ledger.postSource(m, LedgerService.deriveFromPayment(p), {
      companyId: COMPANY,
      createdById: by,
    }),
  );
  return p;
}

const expected = async (date: string, placeId = main, user = cashier) =>
  Number((await cashClose.get({ date, placeId }, user)).netCashExpected);

beforeAll(async () => {
  await ensureDatabase();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();

  const tenant = { requireCompanyId: () => COMPANY } as any;
  const recipients = {
    actorById: async () => ({ name: 'Test', role: UserRole.CASHIER }),
    byAction: async () => [],
    nameById: async () => null,
  } as any;
  const notifications = { deliver: async () => undefined } as any;
  resolver = new MoneyPlaceResolver();
  ledger = new LedgerService(
    ds.getRepository(LedgerEntry),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds.getRepository(EmployeePayment),
    ds.getRepository(PayrollAdjustment),
    tenant,
    ds,
    resolver,
  );
  const periodLock = new PeriodLockService(ds.getRepository(CashCloseRecord), tenant);
  money = new MoneyPlacesService(
    ds.getRepository(MoneyTransfer),
    ds,
    tenant,
    ledger,
    resolver,
    periodLock,
    notifications,
    recipients,
  );
  cashClose = new CashCloseService(
    ds.getRepository(CashCloseRecord),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds,
    tenant,
    resolver,
    ledger,
    money,
  );
  expenses = new ExpensesService(
    ds.getRepository(Expense),
    ds.getRepository(User),
    tenant,
    ds,
    ledger,
    periodLock,
    { record: async () => undefined } as any,
    // Chiqimni faqat rahbar tasdiqlaydi (sozlanmagan korxona defaulti).
    { can: async (_c: string, _u: string, role: string) => role === UserRole.COMPANY_ADMIN } as any,
    notifications,
    recipients,
    { reallocate: async () => undefined } as any,
    { findCaseIdForItem: async () => null } as any,
  );

  await ds.getRepository(Company).save(ds.getRepository(Company).create({ id: COMPANY, name: 'Kassa test' }));
  const user = (id: string, role: UserRole, phone: string) =>
    ds.getRepository(User).create({ id, companyId: COMPANY, fullName: role, phone, passwordHash: 'x', role });
  await ds.getRepository(User).save([
    user(ADMIN, UserRole.COMPANY_ADMIN, '+998900000001'),
    user(CASHIER, UserRole.CASHIER, '+998900000002'),
    user(CASHIER2, UserRole.CASHIER, '+998900000003'),
    user(OPERATOR, UserRole.OPERATOR, '+998900000004'),
  ]);
  await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({ id: CUSTOMER, companyId: COMPANY, fullName: 'Mijoz', phoneNumber: '+998911111111' }),
  );
  await ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      id: ORDER,
      companyId: COMPANY,
      orderNumber: 1,
      customerId: CUSTOMER,
      status: OrderLifecycleStatus.COMPLETED,
      totalAmount: '0.00',
      paidAmount: '0.00',
    }),
  );
  // Kassalar ochiladi (asosiy + rahbar kassasi).
  await money.list(admin);
  main = await ds.transaction((m) => resolver.singleton(m, COMPANY, MoneyPlaceKind.CASH_DRAWER));
  ownerCash = await ds.transaction((m) => resolver.ownerCashFor(m, COMPANY, ADMIN));
}, 120000);

/** Kassa balansi — daftardan (jonli). */
const balance = (placeId: string) =>
  ds.transaction((m) => ledger.cashBalanceOfPlace(m, COMPANY, placeId));
const expenseBy = (amount: number) =>
  ds.getRepository(Expense).findOneByOrFail({ companyId: COMPANY, amount: amount.toFixed(2) });

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});


/*
 * Bitta korxonaning ikki kuni: kecha (Y) va bugun. Holat raqamlari —
 * `docs/agents/kassa-model.md` jadvali.
 */
describe('Kecha: pul qayerda tursa, o‘sha yerga (1–3)', () => {
  // 0-qoida: YANGI pulni faqat kassir qabul qiladi (server rahbarni rad etadi —
  // `cash-integrity.spec.ts`). Quyidagi rahbar yozuvlari — qoidadan OLDINGI
  // ma'lumot: u o'zgarmasligi va to'g'ri joyda turishi kerak.
  it('1–2. kassir olgan naqd — Asosiy kassa; rahbarning eski yozuvi ham qutida', async () => {
    await cashPayment(300_000, at(yesterday(), '09:00'), CASHIER);
    await cashPayment(200_000, at(yesterday(), '09:30'), ADMIN);
    expect(await expected(yesterday())).toBe(500_000);
    expect(await balance(ownerCash)).toBe(0);
  });

  it('3. eski yozuv: Rahbar kassasiga muhrlangan pul o‘sha yerda qoladi, quti o‘zgarmaydi', async () => {
    await cashPayment(50_000, at(yesterday(), '09:40'), ADMIN, ownerCash);
    expect(await balance(ownerCash)).toBe(50_000);
    expect(await expected(yesterday())).toBe(500_000);
  });
});

describe('Kecha: chiqim — pulni bergan odam tasdiqlaydi (5–7, 12)', () => {
  let opId: string;

  it('5. kassir kassadan berdi — darhol chiqadi', async () => {
    const e = await expenses.create(
      { amount: 40_000, category: ExpenseCategory.CHEMICALS, spentAt: at(yesterday(), '10:00').toISOString() } as any,
      cashier,
    );
    expect(e!.status).toBe(ExpenseStatus.APPROVED);
    expect(e!.sourcePlaceId).toBe(main);
    expect(await expected(yesterday())).toBe(460_000);
  });

  it('6. operator yozdi — «kassadan berilishi kutilmoqda», hisobdan AYIRILMAYDI', async () => {
    const e = await expenses.create(
      { amount: 30_000, category: ExpenseCategory.WATER, spentAt: at(yesterday(), '11:00').toISOString() } as any,
      operator,
    );
    opId = e!.id;
    expect(e!.status).toBe(ExpenseStatus.PENDING);
    expect(e!.awaitingCash).toBe(true);
    const day = await cashClose.get({ date: yesterday(), placeId: main }, cashier);
    expect(Number(day.netCashExpected)).toBe(460_000);
    expect(day.cashAckCount).toBe(1);
  });

  it('12. hal qilinmaguncha kun yopilmaydi', async () => {
    await expect(
      cashClose.save({ date: yesterday(), placeId: main, countedCash: 430_000, close: true }, cashier),
    ).rejects.toThrow(/berilishini kutmoqda/);
  });

  it('7. kassir bor — rahbar «tasdiqlash» bilan pulni bergan bo‘lib qololmaydi', async () => {
    await expect(expenses.approve(opId, admin)).rejects.toThrow(/bergan odam/);
  });

  it('6. kassir «Pul berildi» — chiqim o‘tadi, kassadan ayiriladi', async () => {
    await expenses.cashAck(opId, true, undefined, cashier);
    expect(await expected(yesterday())).toBe(430_000);
  });

  it('12. kassir 410 000 sanab yopadi — 20 000 kamomad, sabab bilan', async () => {
    await expect(
      cashClose.save({ date: yesterday(), placeId: main, countedCash: 410_000, close: true }, cashier),
    ).rejects.toThrow(/sabab/);
    const day = await cashClose.save(
      { date: yesterday(), placeId: main, countedCash: 410_000, note: 'Sanoqda kam chiqdi', close: true },
      cashier,
    );
    expect(Number(day.record?.difference)).toBe(-20_000);
  });
});

describe('Yopilgan kunni tuzatish — naqdga tegmaydi (13–15)', () => {
  let closeId: string;

  beforeAll(async () => {
    closeId = (await cashClose.get({ date: yesterday(), placeId: main }, cashier)).record!.id;
  });

  it('oddiy yo‘l bilan yopilgan kunga yozib bo‘lmaydi', async () => {
    await expect(
      expenses.create(
        { amount: 20_000, category: ExpenseCategory.GAS, spentAt: at(yesterday(), '12:00').toISOString() } as any,
        cashier,
      ),
    ).rejects.toThrow(/Yopilgan kunni tuzatish/);
  });

  it('13. unutilgan 20 000 chiqim — kamomad izohlanadi, kassa o‘zgarmaydi', async () => {
    const e = await expenses.create(
      { amount: 20_000, category: ExpenseCategory.GAS, paidBy: 'company_cash', cashCloseId: closeId, note: 'Chek keyin topildi' } as any,
      cashier,
    );
    expect(e!.status).toBe(ExpenseStatus.APPROVED);
    expect(e!.needsCheck).toBe(true);
    const y = await cashClose.get({ date: yesterday(), placeId: main }, cashier);
    expect(Number(y.record?.corrections?.remaining)).toBe(0);
    expect(Number(y.record?.expectedCash)).toBe(430_000);
    const t = await cashClose.get({ date: today(), placeId: main }, cashier);
    expect(Number(t.openingBalance)).toBe(410_000);
  });

  it('kechagi chiqimning izohi tuzatiladi, summasi — yo‘q (tuzatishga yo‘naltiradi)', async () => {
    const row = await expenseBy(40_000);
    await expect(expenses.update(row.id, { note: 'Kimyo' } as any, admin)).resolves.toBeTruthy();
    await expect(expenses.update(row.id, { amount: 35_000 } as any, admin)).rejects.toThrow(/Yopilgan kunni tuzatish/);
  });

  it('14. rahbar: yopilgan kundagi chiqim «Xato yozuv» — ortiqcha izohlanadi, kassa o‘zgarmaydi', async () => {
    const row = await expenseBy(40_000);
    await expenses.check(row.id, 'error', 'Ikki marta yozilgan', admin);
    const e = await ds.getRepository(Expense).findOneByOrFail({ id: row.id });
    expect(e.status).toBe(ExpenseStatus.REJECTED);
    expect(e.voidedCloseId).toBe(closeId);
    const y = await cashClose.get({ date: yesterday(), placeId: main }, cashier);
    expect(Number(y.record?.corrections?.remaining)).toBe(-40_000);
    expect(Number((await cashClose.get({ date: today(), placeId: main }, cashier)).openingBalance)).toBe(410_000);
  });

  it('15. «Asossiz sarf» — chiqim qoladi, faqat belgilanadi; sababsiz yo‘q', async () => {
    const row = await expenseBy(30_000);
    await expect(expenses.check(row.id, 'unjustified', '', admin)).rejects.toThrow(/Sababini/);
    await expenses.check(row.id, 'unjustified', 'Ruxsatsiz xarid', admin);
    const e = await ds.getRepository(Expense).findOneByOrFail({ id: row.id });
    expect(e.status).toBe(ExpenseStatus.APPROVED);
    expect(e.checkResult).toBe('unjustified');
  });

  it('daftar tekshiruvi tuzatishlardan keyin ham mos', async () => {
    expect((await ledger.reconcile()).ok).toBe(true);
  });
});

describe('Bugun (7, 9, 10–11)', () => {
  it('7. rahbar Asosiy kassadan chiqim yozdi — kassir «Pul berildi» deguncha chiqmaydi', async () => {
    const e = await expenses.create({ amount: 20_000, category: ExpenseCategory.RENT, sourcePlaceId: main } as any, admin);
    expect(e!.status).toBe(ExpenseStatus.PENDING);
    expect(await expected(today())).toBe(410_000);
    await expect(expenses.cashAck(e!.id, true, undefined, admin)).rejects.toThrow();
    await expenses.cashAck(e!.id, true, undefined, cashier);
    expect(await expected(today())).toBe(390_000);
  });

  it('9. kassirsiz sex — ISTISNO YO‘Q: rahbar yozgan chiqim kassirni kutadi', async () => {
    await ds.getRepository(User).update({ role: UserRole.CASHIER }, { isActive: false });
    let id: string | undefined;
    try {
      const e = await expenses.create({ amount: 5_000, category: ExpenseCategory.RENT, sourcePlaceId: main } as any, admin);
      id = e!.id;
      // Pulni beradigan odam yo'q — chiqim o'tmaydi va kassadan ayirilmaydi.
      expect(e!.status).toBe(ExpenseStatus.PENDING);
      await expect(expenses.cashAck(id, true, undefined, admin)).rejects.toThrow();
      expect(await expected(today(), main, admin)).toBe(390_000);
    } finally {
      await ds.getRepository(User).update({ role: UserRole.CASHIER }, { isActive: true });
    }
    // Kassir qo'shilgach hal qiladi: pul berilmagan — sabab bilan rad.
    await expenses.cashAck(id!, false, 'Pul berilmagan', cashier);
    expect(await expected(today())).toBe(390_000);
  });

  it('10. rahbar qo‘ygan pul kassir qabul qilmaguncha o‘tmaydi; o‘zi qabul qilolmaydi', async () => {
    const t = await money.create({ fromPlaceId: ownerCash, toPlaceId: main, amount: 30_000 }, admin);
    expect(t!.status).toBe(MoneyTransferStatus.PENDING);
    await expect(money.confirm(t!.id, admin)).rejects.toThrow();
    await money.confirm(t!.id, cashier);
    expect(await expected(today())).toBe(420_000);
  });

  it('11. rahbar Asosiy kassadan pulni o‘zi ololmaydi', async () => {
    await expect(
      money.create({ fromPlaceId: main, toPlaceId: ownerCash, amount: 10_000 }, admin),
    ).rejects.toThrow(/kassir/);
  });

  it('«Topshirish» ikki marta bosilsa — bitta o‘tkazma', async () => {
    const requestId = randomUUID();
    const input = { fromPlaceId: main, toPlaceId: ownerCash, amount: 10_000, requestId };
    const [a, b] = await Promise.all([money.create(input, cashier), money.create(input, cashier)]);
    expect((await money.create(input, cashier))!.id).toBe(a!.id);
    expect(b!.id).toBe(a!.id);
    expect(await ds.getRepository(MoneyTransfer).count({ where: { clientRequestId: requestId } })).toBe(1);
  });
});

describe('Kecha qayta ochildi — tuzatishlar oddiy yozuvga qaytadi', () => {
  it('kechroq yozilgan chiqim naqddan chiqadi, xato yozuvning puli kassaga qaytadi', async () => {
    await cashClose.reopen(yesterday(), main, admin);
    // 500 000 − 30 000 (operator) − 20 000 (unutilgan); xato 40 000 endi yo'q.
    expect(await expected(yesterday())).toBe(450_000);
    expect((await ds.getRepository(Expense).findOneByOrFail({ amount: '20000.00', category: ExpenseCategory.GAS })).cashCloseId).toBeNull();
    expect((await ledger.reconcile()).ok).toBe(true);
  });

  it('daftarni qayta qurish xuddi shu natijani beradi', async () => {
    const before = await balance(main);
    const { reconcile } = await ledger.rebuild();
    expect(reconcile.ok).toBe(true);
    expect(await balance(main)).toBe(before);
    expect(await expected(yesterday())).toBe(450_000);
  });
});

describe('18. Mas‘ul kassir ishdan ketdi — kassa umumiy bo‘ladi', () => {
  it('pul qulflanib qolmaydi: boshqa kassir boshqara oladi', async () => {
    const drawer = await ds.getRepository(MoneyPlace).save(
      ds.getRepository(MoneyPlace).create({
        companyId: COMPANY,
        kind: MoneyPlaceKind.CASH_DRAWER,
        name: 'Ikkinchi stol',
        userId: CASHIER2,
        archivedAt: null,
      }),
    );
    expect((await money.list(cashier)).places.find((p) => p.id === drawer.id)?.canSend).toBe(false);
    await ds.getRepository(User).update({ id: CASHIER2 }, { isActive: false });
    const place = (await money.list(cashier)).places.find((p) => p.id === drawer.id);
    expect(place?.userId).toBeNull();
    expect(place?.canSend).toBe(true);
    expect(await ds.transaction((m) => resolver.singleton(m, COMPANY, MoneyPlaceKind.CASH_DRAWER))).toBe(main);
  });
});
