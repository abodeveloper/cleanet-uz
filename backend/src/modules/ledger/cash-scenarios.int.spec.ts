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
import { splitOrderPayments } from '../payments/split-order-payments';
import { LedgerService } from './ledger.service';
import { MoneyPlaceResolver } from './money-place-resolver.service';
import { MoneyPlacesService } from './money-places.service';
import { CashShiftService } from './cash-shift.service';
import { CashShiftCount } from '../../entities/cash-shift-count.entity';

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
let shifts: CashShiftService;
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
  shifts = new CashShiftService(ds, tenant, ledger, money, notifications, recipients);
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
 * `docs/agents/money/cash-model.md` jadvali.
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

  it('29. kassada yo‘q pulni chiqim qilib bo‘lmaydi — yozuv ham, «Pul berildi» ham', async () => {
    const before = await balance(main);
    const tooMuch = Math.max(0, before) + 1;
    await expect(
      expenses.create({ amount: tooMuch, category: ExpenseCategory.RENT } as any, cashier),
    ).rejects.toThrow('Kassada buncha naqd yo‘q');
    // Operator yozishi mumkin (pul hali chiqmagan), berish esa — yo'q.
    const e = await expenses.create({ amount: tooMuch, category: ExpenseCategory.RENT } as any, operator);
    await expect(expenses.cashAck(e!.id, true, undefined, cashier)).rejects.toThrow('Kassada buncha naqd yo‘q');
    await expenses.cashAck(e!.id, false, 'Kassada pul yo‘q', cashier);
    expect(await balance(main)).toBe(before);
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

/**
 * O'tish: 0-qoidagacha rahbar mijozdan o'zi qabul qilgan naqd «Rahbar
 * kassasi»da yozilgan, lekin jismonan qutida bo'lishi mumkin. Tizim taxmin
 * qilmaydi — rahbardan BIR MARTA so'raydi (`ownerMoveHint`).
 */
describe('O‘tish: «Rahbar kassasidagi pul qutidami?» — bir martalik savol', () => {
  const hintOf = async (user: AuthUser) =>
    (await money.list(user)).places.find((p) => p.id === ownerCash)?.moveHint ?? null;
  const pendingOut = () =>
    ds.getRepository(MoneyTransfer).find({
      where: { companyId: COMPANY, fromPlaceId: ownerCash, status: MoneyTransferStatus.PENDING },
    });

  it('faqat rahbarning o‘ziga va faqat TO‘LOVDAN tushgan puldan so‘raladi', async () => {
    const hint = await hintOf(admin);
    // 3-holatda rahbar kassasiga to'lovdan 50 000 tushgan; kassir topshirgan
    // pul bunga kirmaydi, summa hozirgi bo'sh puldan ham oshmaydi.
    expect(Number(hint?.amount)).toBeGreaterThan(0);
    expect(Number(hint?.amount)).toBeLessThanOrEqual(50_000);
    expect(Number(hint?.amount)).toBeLessThanOrEqual(await balance(ownerCash));
    expect(await hintOf(cashier)).toBeNull();
  });

  it('«Yo‘q, pul menda» — hech narsa ko‘chmaydi, savol yopiladi', async () => {
    const before = await balance(ownerCash);
    await money.answerOwnerMoveHint(ownerCash, false, admin);
    expect(await balance(ownerCash)).toBe(before);
    expect(await pendingOut()).toHaveLength(0);
    expect(await hintOf(admin)).toBeNull();
  });

  it('«Ha, qutida» — Asosiy kassaga topshiriladi, kassir qabul qilgach o‘tadi', async () => {
    await ds.getRepository(MoneyPlace).update({ id: ownerCash }, { moveHintResolvedAt: null });
    const amount = Number((await hintOf(admin))!.amount);
    const ownerBefore = await balance(ownerCash);
    const mainBefore = await balance(main);

    await money.answerOwnerMoveHint(ownerCash, true, admin);
    const [transfer] = await pendingOut();
    expect(Number(transfer.amount)).toBe(amount);
    expect(transfer.toPlaceId).toBe(main);
    // Rahbarning so'zi bilan o'zi o'tib ketmaydi — qutini kassir sanaydi.
    expect(await balance(main)).toBe(mainBefore);
    expect(await hintOf(admin)).toBeNull();

    await money.confirm(transfer.id, cashier);
    expect(await balance(main)).toBe(mainBefore + amount);
    expect(await balance(ownerCash)).toBe(ownerBefore - amount);
  });

  it('boshqa odam yoki boshqa kassa uchun javob berib bo‘lmaydi', async () => {
    await expect(money.answerOwnerMoveHint(ownerCash, true, cashier)).rejects.toThrow();
    await expect(money.answerOwnerMoveHint(main, true, admin)).rejects.toThrow();
  });
});

/**
 * 6-qoida: bitta qutida navbat bilan ishlaydigan kassirlar. Farq kun
 * oxirida kunni yopgan odamga emas, smenani TOPSHIRGAN kassirga yoziladi.
 */
describe('Smena topshirish (22–24)', () => {
  const cashier2: AuthUser = { userId: CASHIER2, role: UserRole.CASHIER } as AuthUser;
  const pending = async () =>
    (await shifts.list(main, cashier2)).rows.find((r) => r.status === 'pending');

  beforeAll(async () => {
    // 18-holatda ishdan ketgan ikkinchi kassir qaytdi.
    await ds.getRepository(User).update({ id: CASHIER2 }, { isActive: true });
  });

  it('22. ketayotgan kassir sanaydi — qabul qilinguncha daftarga tushmaydi', async () => {
    const before = await balance(main);
    // Farq bilan topshirishda sabab majburiy.
    await expect(
      shifts.count({ placeId: main, countedCash: before - 7_000 }, cashier),
    ).rejects.toThrow(/sabab/);
    await shifts.count({ placeId: main, countedCash: before - 7_000, note: 'Qaytim xato berilgan' }, cashier);
    expect(await balance(main)).toBe(before);
    const p = await pending();
    expect(Number(p!.difference)).toBe(-7_000);
    // O'zi sanaganini o'zi qabul qilmaydi; rahbar ham qabul qilmaydi (0-qoida).
    expect(p!.canAccept).toBe(true);
    await expect(shifts.accept(p!.id, cashier)).rejects.toThrow(/o‘zingiz/);
    await expect(shifts.accept(p!.id, admin)).rejects.toThrow();
  });

  it('23. sanoqdan keyin kassada harakat bo‘lsa — qabul qilinmaydi, qayta sanaladi', async () => {
    const p = await pending();
    await cashPayment(10_000, new Date(), CASHIER);
    await expect(shifts.accept(p!.id, cashier2)).rejects.toThrow(/qayta sanalsin/);
    // Qayta sanoq eskisini almashtiradi (bitta kassada bitta kutilayotgan sanoq).
    const now = await balance(main);
    await shifts.count({ placeId: main, countedCash: now - 7_000, note: 'Qaytim xato berilgan' }, cashier);
    const all = (await shifts.list(main, cashier)).rows;
    expect(all.filter((r) => r.status === 'pending')).toHaveLength(1);
    expect(all.some((r) => r.status === 'cancelled')).toBe(true);
  });

  it('22. kelayotgan kassir qabul qildi — farq TOPSHIRGAN kassirga, shu payt yoziladi', async () => {
    const before = await balance(main);
    const p = await pending();
    await shifts.accept(p!.id, cashier2);
    // Daftar endi sanalgan pulga teng — kechqurun bu farq qayta chiqmaydi.
    expect(await balance(main)).toBe(before - 7_000);
    const saved = await ds.getRepository(CashShiftCount).findOneByOrFail({ id: p!.id });
    expect(saved.countedById).toBe(CASHIER);
    expect(saved.resolvedById).toBe(CASHIER2);
    // Kun hisobida alohida qator; «bo'lishi kerak» sanalgan pul bilan mos.
    const day = await cashClose.get({ date: today(), placeId: main }, cashier);
    expect(Number(day.shiftDiff)).toBe(-7_000);
    expect(Number(day.netCashExpected)).toBe(await balance(main));
  });

  it('24. «Kim qancha» — har kassir qabul qilgan va bergan pul alohida', async () => {
    await cashPayment(40_000, new Date(), CASHIER2);
    const day = await cashClose.get({ date: today(), placeId: main }, cashier);
    const of = (id: string) => day.byPerson.find((p) => p.userId === id);
    expect(Number(of(CASHIER2)!.cashIn)).toBe(40_000);
    expect(Number(of(CASHIER)!.cashIn)).toBeGreaterThanOrEqual(10_000);
    // Jadval yig'indisi kun hisobidagi kirim/chiqim bilan mos.
    const totalIn = day.byPerson.reduce((s, p) => s + Number(p.cashIn), 0);
    const totalOut = day.byPerson.reduce((s, p) => s + Number(p.cashOut), 0);
    expect(totalIn - totalOut).toBe(
      Number(day.cashIn) - Number(day.refunds) - Number(day.expensesTotal) - Number(day.salaryPaid),
    );
  });

  it('mas’ulli kassada smena yo‘q; daftarni qayta qurish va tekshiruv mos', async () => {
    await expect(shifts.count({ placeId: ownerCash, countedCash: 0 }, cashier)).rejects.toThrow();
    const before = await balance(main);
    await ledger.rebuild();
    expect(await balance(main)).toBe(before);
    expect((await ledger.reconcile()).ok).toBe(true);
  });
});

describe('Buyurtma bo‘lindi — naqd avans ham bo‘linadi (25)', () => {
  it('25. pul qimirlamaydi: kassa, kun va kassir o‘sha, faqat yozuv ikki buyurtmaga ajraladi', async () => {
    const orders = ds.getRepository(Order);
    const make = (n: number, total: number, paid: number) =>
      orders.save(
        orders.create({
          companyId: COMPANY,
          orderNumber: n,
          customerId: CUSTOMER,
          status: OrderLifecycleStatus.QUEUED,
          totalAmount: total.toFixed(2),
          paidAmount: paid.toFixed(2),
        }),
      );
    // 150 000 lik buyurtma, 100 000 avans; 90 000 lik qismi ajratildi.
    const parent = await make(2, 60_000, 100_000);
    const child = await make(3, 90_000, 0);
    const advance = await cashPayment(100_000, new Date(), CASHIER);
    await ds.getRepository(Payment).update({ id: advance.id }, { orderId: parent.id });

    const before = await balance(main);
    const dayBefore = await cashClose.get({ date: today(), placeId: main }, cashier);
    await ds.transaction((m) =>
      splitOrderPayments(m, {
        companyId: COMPANY,
        parentId: parent.id,
        childId: child.id,
        coverFirst: 'child',
      }),
    );

    expect(await balance(main)).toBe(before);
    const dayAfter = await cashClose.get({ date: today(), placeId: main }, cashier);
    expect(dayAfter.cashIn).toBe(dayBefore.cashIn);
    expect(dayAfter.refunds).toBe(dayBefore.refunds);
    // Kassirning summasi o'sha; yozuvlar SONI bittaga oshadi (bitta yozuv ikkiga ajraldi).
    const sums = (d: typeof dayBefore) =>
      d.byPerson.map((p) => [p.userId, p.cashIn, p.cashOut]);
    expect(sums(dayAfter)).toEqual(sums(dayBefore));
    const paid = async (id: string) =>
      Number((await orders.findOneByOrFail({ id })).paidAmount);
    expect([await paid(parent.id), await paid(child.id)]).toEqual([10_000, 90_000]);

    await ledger.rebuild();
    expect(await balance(main)).toBe(before);
    expect((await ledger.reconcile()).ok).toBe(true);
  });
});

describe('Yopilgan kun orqa sanali yozuv bilan o‘zgarmaydi (26–27)', () => {
  const key = (back: number) => businessDayKeyOf(new Date(Date.now() - back * DAY));
  const D1 = key(6);
  const D2 = key(5);
  const spend = (spentAt: Date, amount: number) =>
    expenses.create(
      { amount, category: ExpenseCategory.FOOD, spentAt: spentAt.toISOString() } as any,
      cashier,
    );

  beforeAll(async () => {
    // Ikkala kun kechqurun 19:00 da sanalgan.
    for (const day of [D1, D2]) {
      await cashClose.save({ date: day, placeId: main, countedCash: 90_000, note: 'Sanaldi', close: true }, cashier);
      await ds
        .getRepository(CashCloseRecord)
        .update({ companyId: COMPANY, businessDate: day }, { closedAt: at(day, '19:00') });
    }
  });

  const openingAfter = async () =>
    Number((await cashClose.get({ date: key(4), placeId: main }, cashier)).openingBalance);

  it('26. birinchi kunning sanoqdan KEYINGI vaqti ham yopiq: undan keyingi kun sanalgan', async () => {
    expect(await openingAfter()).toBe(90_000);
    await expect(spend(at(D1, '20:00'), 5_000)).rejects.toThrow(/Yopilgan kunni tuzatish/);
    // Xabar tuzatiladigan (sanalgan) kunni aytadi, yozuv sanasini emas.
    await expect(spend(at(D1, '20:00'), 5_000)).rejects.toThrow(D2.split('-').reverse().join('.'));
    expect(await openingAfter()).toBe(90_000);
  });

  it('26. oxirgi sanoqdan keyin berilgan pul — odatdagidek ertangi kunga tushadi', async () => {
    const e = await spend(at(D2, '20:00'), 5_000);
    expect(await openingAfter()).toBe(85_000);
    await expenses.remove(e!.id, admin);
    expect(await openingAfter()).toBe(90_000);
  });

  it('27. kelmagan kun yopilmaydi, yo‘q sana tushunarli rad etiladi', async () => {
    await expect(
      cashClose.save({ date: key(-1), placeId: main, countedCash: 0, note: 'x', close: true }, cashier),
    ).rejects.toThrow(/hali kelmagan/);
    await expect(
      cashClose.save({ date: '2026-13-45', placeId: main, countedCash: 0, close: true }, cashier),
    ).rejects.toThrow(/sana yo‘q/);
  });

  it('27. kelajak sanali chiqim yozilmaydi', async () => {
    await expect(spend(new Date(Date.now() + DAY), 7_000)).rejects.toThrow(/Kelajakdagi sana/);
  });
});

describe('Rahmat onlayn to‘lovi — kassaga tushmaydi, o‘z hisobidan bankka o‘tadi (33)', () => {
  const kind = async (k: MoneyPlaceKind) =>
    (await money.list(admin)).places.find((p) => p.kind === k);

  it('pul Rahmat joyiga tushadi, kassa va Click o‘zgarmaydi; bankka o‘tgani va komissiya yoziladi', async () => {
    expect(await kind(MoneyPlaceKind.RAHMAT)).toBeUndefined();
    const [drawer, click] = [await balance(main), await kind(MoneyPlaceKind.CLICK)];
    const bankBefore = Number((await kind(MoneyPlaceKind.BANK))?.balance ?? 0);
    const order = await ds.getRepository(Order).findOneByOrFail({ companyId: COMPANY });
    const repo = ds.getRepository(Payment);
    const paid = await repo.save(
      repo.create({
        companyId: COMPANY,
        orderId: order.id,
        amount: '100000.00',
        paymentMethod: PaymentMethod.RAHMAT,
        status: PaymentStatus.COMPLETED,
        type: PaymentType.ORDER,
        externalProvider: 'rahmat',
        confirmedAt: new Date(),
      }),
    );
    await ds.transaction((m) =>
      ledger.postSource(m, LedgerService.deriveFromPayment(paid), { companyId: COMPANY, createdById: null }),
    );
    expect(Number((await kind(MoneyPlaceKind.RAHMAT))!.balance)).toBe(100_000);
    expect(await balance(main)).toBe(drawer);
    expect((await kind(MoneyPlaceKind.CLICK))?.balance).toBe(click?.balance);

    await money.settleClick({ kind: MoneyPlaceKind.RAHMAT, received: 98_000, fee: 2_000 }, admin);
    expect(Number((await kind(MoneyPlaceKind.RAHMAT))!.balance)).toBe(0);
    expect(Number((await kind(MoneyPlaceKind.BANK))!.balance)).toBe(bankBefore + 98_000);
    expect(await balance(main)).toBe(drawer);
  });

  it('Rahmat hisobiga qo‘lda pul qo‘yilmaydi va kassir undan pul bera olmaydi', async () => {
    const place = (await kind(MoneyPlaceKind.RAHMAT))!;
    await expect(money.setOpening(place.id, 5_000, admin)).rejects.toThrow('Rahmat hisobiga');
    await expect(
      ds.transaction((m) => ledger.assertUsableSource(m, COMPANY, place.id, admin)),
    ).rejects.toThrow('Rahmat hisobidan');
  });
});

/**
 * «Ishga tayyorlik» faqat ro'yxatda KO'RINADIGAN kassani so'raydi: ketgan
 * rahbarning bo'sh kassasi sanalardi-yu, summa kiritadigan joy ekranda yo'q edi.
 */
describe('Boshlang‘ich puli kiritilmagan kassalar ro‘yxat bilan bir xil', () => {
  const ADMIN2 = '28888888-8888-4888-8888-888888888888';
  const admin2: AuthUser = { userId: ADMIN2, role: UserRole.COMPANY_ADMIN } as AuthUser;
  const asked = async () =>
    (await money.cashPlacesWithoutOpening(COMPANY)).places.map((p) => p.id).sort();
  const listed = async () =>
    (await money.list(admin)).places
      .filter(
        (p) =>
          [MoneyPlaceKind.CASH_DRAWER, MoneyPlaceKind.OWNER_CASH].includes(p.kind) &&
          !p.openingConfirmed,
      )
      .map((p) => p.id)
      .sort();
  let second: string;

  beforeAll(async () => {
    const users = ds.getRepository(User);
    await users.save(
      users.create({
        id: ADMIN2,
        companyId: COMPANY,
        fullName: 'Ikkinchi rahbar',
        phone: '+998900000008',
        passwordHash: 'x',
        role: UserRole.COMPANY_ADMIN,
      }),
    );
    await money.list(admin2);
    second = await ds.transaction((m) => resolver.ownerCashFor(m, COMPANY, ADMIN2));
  });

  it('ikkinchi rahbar ishlayapti — uning kassasi so‘raladi', async () => {
    expect(await asked()).toContain(second);
    expect(await asked()).toEqual(await listed());
  });

  it('ikkinchi rahbar ketdi, kassasi bo‘sh — so‘ralmaydi (ro‘yxat ochilmasdan ham)', async () => {
    await ds.getRepository(User).update({ id: ADMIN2 }, { isActive: false });
    expect(await asked()).not.toContain(second);
    expect(await listed()).not.toContain(second);
    expect(await asked()).toEqual(await listed());
  });

  it('o‘sha kassada pul bor — ko‘rinadi va so‘raladi', async () => {
    await cashPayment(7_000, new Date(), CASHIER, second);
    expect(await balance(second)).toBe(7_000);
    expect(await asked()).toContain(second);
    expect(await asked()).toEqual(await listed());
  });

  it('ketgan kassirning kassasi umumiy bo‘ladi — so‘raladi', async () => {
    const places = ds.getRepository(MoneyPlace);
    const drawer = await places.save(
      places.create({
        companyId: COMPANY,
        kind: MoneyPlaceKind.CASH_DRAWER,
        name: 'Uchinchi stol',
        userId: CASHIER2,
        archivedAt: null,
      }),
    );
    await ds.getRepository(User).update({ id: CASHIER2 }, { isActive: false });
    expect(await asked()).toContain(drawer.id);
    expect(await asked()).toEqual(await listed());
  });

  it('hammasi kiritilgan — hech narsa so‘ralmaydi', async () => {
    for (const id of await listed()) await money.setOpening(id, 0, admin);
    expect(await asked()).toEqual([]);
  });
});

describe('Boshlang‘ich pul kassa sanalgandan KEYIN kiritildi (34)', () => {
  const key = (back: number) => businessDayKeyOf(new Date(Date.now() - back * DAY));
  const D1 = key(3);
  const D2 = key(2);
  let phone = 50;

  /** Mas'uli bor alohida kassa — boshqa holatlarning puli aralashmasin. */
  async function drawerWithCashier() {
    const id = randomUUID();
    await ds.getRepository(User).save(
      ds.getRepository(User).create({
        id,
        companyId: COMPANY,
        fullName: 'Kassir',
        phone: `+9989000000${phone++}`,
        passwordHash: 'x',
        role: UserRole.CASHIER,
      }),
    );
    const place = await ds.getRepository(MoneyPlace).save(
      ds.getRepository(MoneyPlace).create({
        companyId: COMPANY,
        kind: MoneyPlaceKind.CASH_DRAWER,
        userId: id,
      }),
    );
    return { placeId: place.id, user: { userId: id, role: UserRole.CASHIER } as AuthUser };
  }
  const closeDay = async (d: { placeId: string; user: AuthUser }, date: string, counted: number, note?: string) => {
    await cashClose.save({ date, placeId: d.placeId, countedCash: counted, note, close: true }, d.user);
    await ds
      .getRepository(CashCloseRecord)
      .update({ companyId: COMPANY, businessDate: date, placeId: d.placeId }, { closedAt: at(date, '19:00') });
  };
  const day = (placeId: string, date: string) => cashClose.get({ date, placeId }, admin);
  const remaining = async (placeId: string, date: string) =>
    Number((await day(placeId, date)).record!.corrections.remaining);
  const ledgerOk = async () => expect((await ledger.reconcile()).checks.filter((c) => Number(c.diff))).toEqual([]);

  let d: { placeId: string; user: AuthUser };
  beforeAll(async () => {
    d = await drawerWithCashier();
    // Sexda 500 000 bor edi, tizimga kiritilmagan; mijozdan 100 000 olindi.
    await cashPayment(100_000, at(D1, '10:00'), d.user.userId);
    await closeDay(d, D1, 600_000, 'Oldingi pul');
  });

  it('pul ikki marta sanalmaydi: qoldiq sanoqqa teng, ortiqcha izohlanadi', async () => {
    expect(await remaining(d.placeId, D1)).toBe(500_000);
    await money.setOpening(d.placeId, 500_000, admin);
    expect(await balance(d.placeId)).toBe(600_000);
    expect(await remaining(d.placeId, D1)).toBe(0);
    expect((await day(d.placeId, D1)).record!.corrections.items.map((i) => i.kind)).toEqual(['opening']);
    await ledgerOk();
  });

  it('summa tuzatilsa ham, keyingi kun yopilsa ham sanoq o‘zgarmaydi', async () => {
    await money.setOpening(d.placeId, 480_000, admin);
    expect(await balance(d.placeId)).toBe(600_000);
    expect(await remaining(d.placeId, D1)).toBe(20_000);
    await closeDay(d, D2, 600_000);
    await money.setOpening(d.placeId, 500_000, admin);
    expect(await balance(d.placeId)).toBe(600_000);
    expect(await remaining(d.placeId, D1)).toBe(0);
    await ledger.rebuild();
    expect(await balance(d.placeId)).toBe(600_000);
    await ledgerOk();
  });

  it('kun qayta ochilsa oddiy boshlang‘ich pulga qaytadi va kun farqsiz yopiladi', async () => {
    await cashClose.reopen(D2, d.placeId, admin);
    await cashClose.reopen(D1, d.placeId, admin);
    expect(Number((await day(d.placeId, D1)).netCashExpected)).toBe(600_000);
    await closeDay(d, D1, 600_000);
    expect(await balance(d.placeId)).toBe(600_000);
    await ledgerOk();
  });

  it('sanoqqa kirgan boshlang‘ich pul keyin o‘zgartirilsa — faqat kun farqi o‘zgaradi', async () => {
    // Sinovda yopish vaqti orqaga surilgan — kiritilgan payt undan ham oldin.
    await ds
      .getRepository(MoneyPlace)
      .update({ id: d.placeId }, { openingConfirmedAt: at(D1, '08:00') });
    await money.setOpening(d.placeId, 520_000, admin);
    expect(await balance(d.placeId)).toBe(600_000);
    expect(await remaining(d.placeId, D1)).toBe(-20_000);
    await money.setOpening(d.placeId, 0, admin);
    expect(await balance(d.placeId)).toBe(600_000);
    expect(await remaining(d.placeId, D1)).toBe(500_000);
    await ledger.rebuild();
    expect(await balance(d.placeId)).toBe(600_000);
    await ledgerOk();
  });

  it('harakatsiz yopilgan kun ham hisobga olinadi', async () => {
    const empty = await drawerWithCashier();
    await closeDay(empty, D1, 300_000, 'Oldingi pul');
    await money.setOpening(empty.placeId, 300_000, admin);
    expect(await balance(empty.placeId)).toBe(300_000);
    expect(await remaining(empty.placeId, D1)).toBe(0);
    await cashClose.reopen(D1, empty.placeId, admin);
    expect(Number((await day(empty.placeId, D1)).netCashExpected)).toBe(300_000);
  });

  it('ilgari ikki marta sanalgan pul summa qayta saqlansa to‘g‘rilanadi', async () => {
    const old = await drawerWithCashier();
    await closeDay(old, D1, 300_000, 'Oldingi pul');
    // Eski xatti-harakat: sanoqdan keyin to'liq naqd bo'lib yozilgan.
    const place = await ds.getRepository(MoneyPlace).findOneByOrFail({ id: old.placeId });
    Object.assign(place, {
      openingBalance: '300000.00',
      openingAt: at(D1, '09:00'),
      openingById: ADMIN,
      openingConfirmedAt: new Date(),
    });
    await ds.getRepository(MoneyPlace).save(place);
    await ds.transaction((m) =>
      ledger.postSource(m, LedgerService.deriveFromOpening(place), { companyId: COMPANY, createdById: ADMIN }),
    );
    expect(await balance(old.placeId)).toBe(600_000);
    await money.setOpening(old.placeId, 300_000, admin);
    expect(await balance(old.placeId)).toBe(300_000);
    await ledgerOk();
  });
});
