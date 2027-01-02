import { randomUUID } from 'crypto';
import { createServer, type Server } from 'http';
import type { AddressInfo } from 'net';
import { join } from 'path';
import { DataSource } from 'typeorm';
import {
  LedgerAccount,
  OrderLifecycleStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { FinancialAuditService } from '../../common/services/financial-audit.service';
import { CompaniesService } from '../companies/companies.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';
import { FinancialAuditLog } from '../../entities/financial-audit-log.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { User } from '../../entities/user.entity';
import { CompanyClickService } from '../click/company-click.service';
import { LedgerService } from '../ledger/ledger.service';
import { PaymentsService } from '../payments/payments.service';
import { WaiverRequestsService } from '../payments/waiver-requests.service';
import { CompanyOnlinePayService } from './company-online-pay.service';
import { CompanyRahmatService } from './company-rahmat.service';
import { RahmatPayService } from './rahmat-pay.service';
import { RahmatClient } from './rahmat.client';
import { buildRahmatSign } from './rahmat.util';

/**
 * Rahmat to'lovining TO'LIQ yo'li: havola → hisob → xabar → daftar. Rahmat o'rnida
 * hujjatdagi javoblarni beradigan soxta server (haqiqiy sinov muhiti yopiq edi,
 * 2027-01-02) — ya'ni bu test bizning mantiqni isbotlaydi, ularning serverini emas.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
};
const DATABASE = `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_rahmat`;
const COMPANY = '11111111-1111-1111-1111-111111111111';
const CASHIER = '33333333-3333-3333-3333-333333333333';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';
const SECRET = 'sinov-kaliti';
const cashier: AuthUser = {
  sub: CASHIER,
  userId: CASHIER,
  companyId: COMPANY,
  role: UserRole.CASHIER,
  fullName: 'Kassir',
};

type Invoice = {
  uuid: string;
  body: Record<string, any>;
  status: string | null;
  deleted: boolean;
};
const remote = {
  invoices: [] as Invoice[],
  auth: 0,
  down: false,
  blocked: false,
};

let server: Server;
let ds: DataSource;
let payments: PaymentsService;
let rahmat: RahmatPayService;
let ledger: LedgerService;
let settings: CompanyRahmatService;

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const send = (code: number, json: unknown) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(json));
      };
      const fail = (code: number, c: string) =>
        send(code, { success: false, error: { code: c, details: c } });
      if (remote.blocked) {
        res.writeHead(403, { 'Content-Type': 'text/html' });
        return res.end('<html>Access Forbidden</html>');
      }
      if (remote.down) return fail(502, 'DOWN');
      const body = raw ? JSON.parse(raw) : {};
      if (req.url === '/auth') {
        remote.auth += 1;
        return body.secret === SECRET
          ? send(200, { token: 'jwt', role: 'x', expiry: 'x' })
          : fail(403, 'ERROR_ACCESS_DENIED');
      }
      if (req.headers.authorization !== 'Bearer jwt')
        return fail(401, 'ERROR_TOKEN');
      if (req.method === 'POST' && req.url === '/payment/invoice') {
        const uuid = `00000000-0000-0000-0000-${String(remote.invoices.length + 1).padStart(12, '0')}`;
        remote.invoices.push({ uuid, body, status: null, deleted: false });
        return send(200, {
          success: true,
          data: { uuid, checkout_url: `https://app.rhmt.uz/invoice/${uuid}` },
        });
      }
      const inv = remote.invoices.find(
        (i) => req.url === `/payment/invoice/${i.uuid}`,
      );
      if (!inv) return fail(404, 'ERROR_NOT_FOUND');
      if (req.method === 'DELETE') {
        if (inv.status === 'success') return fail(400, 'ERROR_FIELDS');
        inv.deleted = true;
        return send(200, { success: true, data: null });
      }
      return send(200, {
        success: true,
        data: {
          uuid: inv.uuid,
          payment: inv.status ? { status: inv.status } : null,
        },
      });
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const admin = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await admin.initialize();
  if (
    !(
      await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [
        DATABASE,
      ])
    ).length
  ) {
    await admin.query(`CREATE DATABASE "${DATABASE}"`);
  }
  await admin.destroy();
  ds = await new DataSource({
    type: 'postgres',
    ...DB,
    database: DATABASE,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  }).initialize();

  const tenant = { requireCompanyId: () => COMPANY } as any;
  const log = { log: async () => undefined } as any;
  const platform = {
    getPublicApiBaseUrl: async () => 'https://api.test',
  } as any;
  const features = { assert: async () => undefined } as any;
  const companies = ds.getRepository(Company);
  ledger = new LedgerService(
    ds.getRepository(LedgerEntry),
    ds.getRepository(Payment),
    ds.getRepository(Expense),
    ds.getRepository(EmployeePayment),
    ds.getRepository(PayrollAdjustment),
    tenant,
    ds,
  );
  const client = new RahmatClient({
    get: (k: string) => (k === 'RAHMAT_API_URL' ? apiUrl : undefined),
  } as any);
  settings = new CompanyRahmatService(
    companies,
    tenant,
    platform,
    features,
    client,
  );
  const click = new CompanyClickService(companies, tenant, platform, features);
  const waivers = Object.assign(
    Object.create(WaiverRequestsService.prototype),
    { sumPendingForOrder: async () => 0 },
  );
  payments = new PaymentsService(
    ds.getRepository(Payment),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    ds.getRepository('OrderItem') as any,
    companies,
    tenant,
    ds,
    log,
    {} as any,
    ledger,
    new FinancialAuditService(ds.getRepository(FinancialAuditLog), tenant),
    { record: async () => undefined } as any,
    waivers,
    { can: async () => true } as any,
    new CompanyOnlinePayService(companies, click, platform),
    { get: () => null } as any,
    {
      closeShort: async () => undefined,
      recordShort: async () => null,
      withShorts: async (r: unknown[]) => r,
      assertEditable: async () => undefined,
    } as any,
  );
  rahmat = new RahmatPayService(
    ds.getRepository(Payment),
    companies,
    payments,
    settings,
    client,
    platform,
  );

  await companies.save(
    companies.create({
      id: COMPANY,
      name: 'Test',
      clickOnlineEnabled: true,
      clickMerchantId: '1',
      clickServiceId: '2',
      clickSecretKey: 'c',
      rahmatOnlineEnabled: true,
      rahmatApplicationId: 'app',
      rahmatSecretKey: SECRET,
      rahmatStoreId: '6',
      rahmatMxik: '10202001001000000',
      rahmatPackageCode: '1',
      rahmatVatPercent: 12,
    }),
  );
  await ds.getRepository(User).save(
    ds.getRepository(User).create({
      id: CASHIER,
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
}, 60_000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
  await new Promise((r) => server.close(r));
});

beforeEach(async () => {
  remote.down = false;
  await ds
    .getRepository(Company)
    .update(COMPANY, { rahmatAllowed: true, rahmatOnlineEnabled: true });
});

let seq = 1;
const makeOrder = (total: number, over: Partial<Order> = {}) =>
  ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      companyId: COMPANY,
      orderNumber: seq++,
      customerId: CUSTOMER,
      status: OrderLifecycleStatus.COMPLETED,
      totalAmount: total.toFixed(2),
      paidAmount: '0.00',
      completedAt: new Date(),
      deliveredAt: new Date(),
      ...over,
    }),
  );
const order = (id: string) => ds.getRepository(Order).findOneByOrFail({ id });
const payment = (id: string) =>
  ds.getRepository(Payment).findOneByOrFail({ id });
const balance = async (a: LedgerAccount) =>
  Number(
    (await ledger.getBalances()).find((r) => r.account === a)?.balance ?? 0,
  );

async function openLink(orderId: string, amount?: number) {
  const link = await payments.createOrderClickCheckout(
    orderId,
    amount ? { amount } : {},
    cashier,
  );
  const res = await rahmat.open(link.paymentId);
  if (res.kind !== 'redirect') throw new Error(res.kind);
  return { link, invoice: remote.invoices.at(-1)! };
}
/** Mijoz to'ladi: Rahmat xabari aynan hujjatdagi maydonlar bilan. */
function callback(inv: Invoice, over: Record<string, unknown> = {}) {
  const b = {
    store_id: 6,
    invoice_id: inv.body.invoice_id,
    amount: inv.body.amount,
    uuid: inv.uuid,
    ...over,
  };
  return rahmat.callback({
    ...b,
    sign: buildRahmatSign(b as any, SECRET),
    ...('sign' in over ? { sign: over.sign as string } : {}),
  } as any);
}

describe('Rahmat to‘lovi', () => {
  it('Click ham yoqilgan korxonada havola Rahmat’niki; hisob faqat bosilganda ochiladi', async () => {
    const o = await makeOrder(150_000);
    const before = remote.invoices.length;
    const link = await payments.createOrderClickCheckout(o.id, {}, cashier);
    expect(link).toMatchObject({
      provider: 'rahmat',
      amount: '150000.00',
      paymentUrl: `https://api.test/rahmat/pay/${link.paymentId}`,
    });
    expect(remote.invoices.length).toBe(before);

    const first = await rahmat.open(link.paymentId);
    expect(first).toEqual({
      kind: 'redirect',
      url: expect.stringContaining('https://app.rhmt.uz/'),
    });
    expect(remote.invoices.at(-1)!.body).toMatchObject({
      store_id: '6',
      amount: 15_000_000,
      callback_url: 'https://api.test/rahmat/callback',
      ofd: [
        {
          qty: 1,
          price: 15_000_000,
          total: 15_000_000,
          vat: 12,
          mxik: '10202001001000000',
          package_code: '1',
        },
      ],
    });
    // Ikkinchi bosish — o'sha hisob.
    expect(await rahmat.open(link.paymentId)).toEqual(first);
    expect(remote.invoices.length).toBe(before + 1);
  });

  it('to‘lov: buyurtma yopiladi, pul Rahmat hisobiga tushadi, takror xabar ikki marta yozmaydi', async () => {
    const o = await makeOrder(100_000);
    const { link, invoice } = await openLink(o.id);
    const [rahmatBefore, clickBefore] = [
      await balance(LedgerAccount.RAHMAT),
      await balance(LedgerAccount.CLICK),
    ];
    expect(await callback(invoice)).toEqual({ success: true });
    expect(await callback(invoice)).toEqual({ success: true });
    expect(Number((await order(o.id)).paidAmount)).toBe(100_000);
    expect(await payment(link.paymentId)).toMatchObject({
      status: PaymentStatus.COMPLETED,
      paymentMethod: PaymentMethod.RAHMAT,
      externalId: invoice.uuid,
    });
    expect((await balance(LedgerAccount.RAHMAT)) - rahmatBefore).toBe(100_000);
    expect(await balance(LedgerAccount.CLICK)).toBe(clickBefore);
    expect(await rahmat.open(link.paymentId)).toEqual({ kind: 'paid' });
    expect((await ledger.rebuild()).reconcile.ok).toBe(true);
  });

  it('bir vaqtda kelgan ikkita xabar pulni bir marta yozadi', async () => {
    const o = await makeOrder(70_000);
    const { invoice } = await openLink(o.id);
    const res = await Promise.all([
      callback(invoice),
      callback(invoice),
      callback(invoice),
    ]);
    expect(res.every((r) => r.success)).toBe(true);
    expect(Number((await order(o.id)).paidAmount)).toBe(70_000);
  });

  it('noto‘g‘ri imzo, summa va begona raqam rad etiladi', async () => {
    const o = await makeOrder(50_000);
    const { invoice } = await openLink(o.id);
    expect((await callback(invoice, { sign: 'f'.repeat(32) })).success).toBe(
      false,
    );
    expect((await callback(invoice, { amount: 100 })).success).toBe(false);
    expect((await callback(invoice, { invoice_id: '123' })).success).toBe(
      false,
    );
    expect((await rahmat.callback({})).success).toBe(false);
    expect(
      (await rahmat.callback({ invoice_id: { a: 1 }, uuid: ['x'] } as any))
        .success,
    ).toBe(false);
    expect(Number((await order(o.id)).paidAmount)).toBe(0);
  });

  it('mijoz to‘lab turganda naqd olindi — Rahmat rad etiladi, ikki marta to‘lanmaydi', async () => {
    const o = await makeOrder(80_000);
    const { link, invoice } = await openLink(o.id);
    await ds.getRepository(Order).update(o.id, { paidAmount: '80000.00' });
    expect((await callback(invoice)).success).toBe(false);
    expect((await payment(link.paymentId)).status).not.toBe(
      PaymentStatus.COMPLETED,
    );
    expect(Number((await order(o.id)).paidAmount)).toBe(80_000);
    expect(await rahmat.open(link.paymentId)).toEqual({ kind: 'gone' });
  });

  it('qisman naqd — havola qoldiqqa kichrayadi, eski hisob yopiladi va endi o‘tmaydi', async () => {
    const o = await makeOrder(100_000);
    const { link, invoice: old } = await openLink(o.id);
    await ds.getRepository(Order).update(o.id, { paidAmount: '30000.00' });
    expect((await callback(old)).success).toBe(false);
    expect((await rahmat.open(link.paymentId)).kind).toBe('redirect');
    const fresh = remote.invoices.at(-1)!;
    expect(fresh.body.amount).toBe(7_000_000);
    expect(fresh.body.invoice_id).not.toBe(old.body.invoice_id);
    await new Promise((r) => setTimeout(r, 50));
    expect(old.deleted).toBe(true);
    expect((await callback(old)).success).toBe(false);
    expect((await callback(fresh)).success).toBe(true);
    expect(Number((await order(o.id)).paidAmount)).toBe(100_000);
  });

  it('bir to‘lovga ikkita hisob ham to‘lansa — ikkinchisi rad etiladi', async () => {
    const o = await makeOrder(60_000);
    const { link, invoice: a } = await openLink(o.id);
    await ds
      .getRepository(Payment)
      .update(link.paymentId, { externalExpiresAt: new Date() });
    await rahmat.open(link.paymentId);
    const b = remote.invoices.at(-1)!;
    expect(b.uuid).not.toBe(a.uuid);
    expect((await callback(a)).success).toBe(true);
    expect((await callback(b)).success).toBe(false);
    expect((await callback(a)).success).toBe(true);
    expect(Number((await order(o.id)).paidAmount)).toBe(60_000);
  });

  it('bekor qilingan buyurtma va bekor qilingan havola pul olmaydi', async () => {
    const o = await makeOrder(40_000);
    const { invoice } = await openLink(o.id);
    await ds
      .getRepository(Order)
      .update(o.id, { status: OrderLifecycleStatus.CANCELLED });
    expect((await callback(invoice)).success).toBe(false);

    const o2 = await makeOrder(40_000);
    const two = await openLink(o2.id);
    await payments.cancelAdvance(two.link.paymentId, cashier);
    expect((await callback(two.invoice)).success).toBe(false);
    expect(Number((await order(o2.id)).paidAmount)).toBe(0);
  });

  it('bazadagi kutilmagan xato — rad emas, xato otiladi va hech narsa yozilmaydi', async () => {
    const o = await makeOrder(20_000);
    const { link, invoice } = await openLink(o.id);
    const spy = jest
      .spyOn(ledger, 'postSource')
      .mockRejectedValueOnce(new Error('baza uzildi'));
    await expect(callback(invoice)).rejects.toThrow('baza uzildi');
    spy.mockRestore();
    expect((await payment(link.paymentId)).status).toBe(PaymentStatus.PENDING);
    expect(Number((await order(o.id)).paidAmount)).toBe(0);
    expect((await callback(invoice)).success).toBe(true);
    expect(Number((await order(o.id)).paidAmount)).toBe(20_000);
  });

  it('Rahmat ishlamasa — tushunarli sahifa, to‘lov ochiq qoladi', async () => {
    const o = await makeOrder(20_000);
    const link = await payments.createOrderClickCheckout(o.id, {}, cashier);
    remote.down = true;
    expect(await rahmat.open(link.paymentId)).toEqual({ kind: 'unavailable' });
    remote.down = false;
    expect((await rahmat.open(link.paymentId)).kind).toBe('redirect');
  });

  it('Click havolasi bor korxona Rahmat’ga o‘tdi: summa saqlanadi, yo‘l bitta', async () => {
    await ds
      .getRepository(Company)
      .update(COMPANY, { rahmatOnlineEnabled: false });
    const o = await makeOrder(90_000);
    const old = await payments.createOrderClickCheckout(
      o.id,
      { amount: 25_000 },
      cashier,
    );
    expect(old).toMatchObject({
      provider: 'click',
      paymentUrl: expect.stringContaining('my.click.uz'),
    });
    await ds
      .getRepository(Company)
      .update(COMPANY, { rahmatOnlineEnabled: true });
    // Mijozning o'zi bosdi — xodim kelishgan 25 000 o'zgarmaydi.
    const now = await payments.createOrderClickCheckout(o.id, {}, null);
    expect(now).toMatchObject({
      paymentId: old.paymentId,
      provider: 'rahmat',
      amount: '25000.00',
    });
    expect(await payments.findClickPayment(old.paymentId)).toBeNull();
    expect(
      await ds
        .getRepository(Payment)
        .countBy({ orderId: o.id, status: PaymentStatus.PENDING }),
    ).toBe(1);
  });

  it('avans ham Rahmat orqali tushadi', async () => {
    const o = await makeOrder(0, { status: OrderLifecycleStatus.NEW });
    const p = await ds.getRepository(Payment).save(
      ds.getRepository(Payment).create({
        companyId: COMPANY,
        orderId: o.id,
        amount: '20000.00',
        paymentMethod: PaymentMethod.RAHMAT,
        type: PaymentType.ADVANCE,
        status: PaymentStatus.PENDING,
        externalProvider: 'rahmat',
        recordedById: CASHIER,
      }),
    );
    expect((await rahmat.open(p.id)).kind).toBe('redirect');
    expect((await callback(remote.invoices.at(-1)!)).success).toBe(true);
    expect(Number((await order(o.id)).paidAmount)).toBe(20_000);
  });

  it('kalit bir marta olinadi, har hisobda emas', () => {
    expect(remote.auth).toBe(1);
  });
});

describe('Rahmat bilan solishtirish', () => {
  const later = (min = 30) => new Date(Date.now() + min * 60_000);
  const issueOf = async (id: string) =>
    (await rahmat.issues(COMPANY)).find((i) => i.paymentId === id)?.issue;

  it('xabari kelmagan to‘lov O‘ZI yozilmaydi — rahbar tasdiqlaydi', async () => {
    const o = await makeOrder(33_000);
    const { link, invoice } = await openLink(o.id);
    invoice.status = 'success';
    await rahmat.reconcile(later());
    expect(Number((await order(o.id)).paidAmount)).toBe(0);
    expect(await issueOf(link.paymentId)).toBe('unconfirmed');

    await rahmat.confirmIssue(COMPANY, link.paymentId);
    expect(Number((await order(o.id)).paidAmount)).toBe(33_000);
    expect(await issueOf(link.paymentId)).toBeUndefined();
    // Xabar kechikib kelsa — ikkinchi marta yozilmaydi.
    expect((await callback(invoice)).success).toBe(true);
    expect(Number((await order(o.id)).paidAmount)).toBe(33_000);
  });

  it('xabar kechikib kelsa farq o‘zi yopiladi', async () => {
    const o = await makeOrder(21_000);
    const { link, invoice } = await openLink(o.id);
    invoice.status = 'success';
    await rahmat.reconcile(later());
    expect((await callback(invoice)).success).toBe(true);
    expect(await issueOf(link.paymentId)).toBeUndefined();
    expect(Number((await order(o.id)).paidAmount)).toBe(21_000);
  });

  it('tasdiqlash paytida pul qaytgan yoki kerak bo‘lmay qolgan — yozilmaydi', async () => {
    const a = await makeOrder(11_000);
    const one = await openLink(a.id);
    one.invoice.status = 'success';
    const b = await makeOrder(13_000);
    const two = await openLink(b.id);
    two.invoice.status = 'success';
    await rahmat.reconcile(later());

    one.invoice.status = 'revert';
    await expect(
      rahmat.confirmIssue(COMPANY, one.link.paymentId),
    ).rejects.toThrow('tasdiqlamadi');
    await ds.getRepository(Order).update(b.id, { paidAmount: '13000.00' });
    await expect(
      rahmat.confirmIssue(COMPANY, two.link.paymentId),
    ).rejects.toThrow('endi kerak emas');
    expect(await issueOf(two.link.paymentId)).toBe('unmatched');
    expect(Number((await order(a.id)).paidAmount)).toBe(0);
    expect(Number((await order(b.id)).paidAmount)).toBe(13_000);
  });

  it('to‘lashdan OLDIN ham tekshirilgan havola qaytarilsa — farq baribir ko‘rinadi', async () => {
    const o = await makeOrder(12_000);
    const { link, invoice } = await openLink(o.id);
    await rahmat.reconcile(new Date());
    expect((await payment(link.paymentId)).externalCheckedAt).not.toBeNull();
    expect((await callback(invoice)).success).toBe(true);
    invoice.status = 'revert';
    await rahmat.reconcile(later());
    expect(await issueOf(link.paymentId)).toBe('reverted');
    // Pul o'zicha o'zgarmaydi; rahbar hal qilgach ro'yxatdan chiqadi.
    expect(Number((await order(o.id)).paidAmount)).toBe(12_000);
    await rahmat.resolveIssue(COMPANY, link.paymentId);
    await rahmat.reconcile(later(90));
    expect(await issueOf(link.paymentId)).toBeUndefined();
  });

  it('holati bilinmagan eski to‘lovlar keyingilarini to‘sib qo‘ymaydi, o‘zi esa keyin qayta so‘raladi', async () => {
    const first = await openLink((await makeOrder(18_000)).id);
    expect((await callback(first.invoice)).success).toBe(true);
    const repo = ds.getRepository(Payment);
    const row = await payment(first.link.paymentId);
    const ago = (min: number) => new Date(Date.now() - min * 60_000);
    // Rahmat bu raqamlarni tanimaydi (404) — bir yurishga sig'adigan ellikta.
    await repo.insert(
      Array.from({ length: 50 }, (_, i) => ({
        ...row,
        id: randomUUID(),
        externalId: `nomalum-${i}`,
        confirmedAt: ago(600 - i),
      })),
    );
    first.invoice.status = 'revert';

    await rahmat.reconcile(later());
    await rahmat.reconcile(later(35));
    expect(await issueOf(first.link.paymentId)).toBe('reverted');
    // Bilib bo'lmagani rahbarga farq deb ko'rsatilmaydi.
    expect(await repo.countBy({ externalIssue: 'unchecked' })).toBe(50);
    const shown = (await rahmat.issues(COMPANY)).map((i) => i.issue as string);
    expect(shown).not.toContain('unchecked');

    // Rahmat keyinroq javob berdi: «qaytarilgan» — endi ko'rinadi.
    const late = await repo.findOneByOrFail({ externalId: 'nomalum-0' });
    await repo.update(late.id, { externalId: first.invoice.uuid });
    await rahmat.reconcile(later(40));
    expect(await issueOf(late.id)).toBeUndefined();
    await rahmat.reconcile(later(120));
    expect(await issueOf(late.id)).toBe('reverted');
  });

  it('bekor qilingan va summasi o‘zgargan havolaning hisobi Rahmat’da yopiladi, amaldagisi — yo‘q', async () => {
    const cancelled = await openLink((await makeOrder(15_000)).id);
    await payments.cancelAdvance(cancelled.link.paymentId, cashier);
    const shrunkOrder = await makeOrder(16_000);
    const shrunk = await openLink(shrunkOrder.id);
    await ds
      .getRepository(Order)
      .update(shrunkOrder.id, { paidAmount: '6000.00' });
    await payments.reconcileClickLink(shrunk.link.paymentId);
    const live = await openLink((await makeOrder(17_000)).id);

    await rahmat.closeStaleInvoices();
    expect(cancelled.invoice.deleted).toBe(true);
    expect(shrunk.invoice.deleted).toBe(true);
    expect(live.invoice.deleted).toBe(false);
    expect((await payment(shrunk.link.paymentId)).externalUrl).toBeNull();
  });
});

describe('Rahmat kaliti va ruxsat', () => {
  it('kalit oddiy korxona so‘rovida kelmaydi', async () => {
    const c = await ds.getRepository(Company).findOneByOrFail({ id: COMPANY });
    expect(c.rahmatApplicationId).toBe('app');
    expect(JSON.stringify(c)).not.toContain(SECRET);
    expect(JSON.stringify(await settings.getSettings())).not.toContain(SECRET);
  });

  it('sozlama saqlanganda korxonaning boshqa maydonlari o‘zgarmaydi', async () => {
    await ds
      .getRepository(Company)
      .update(COMPANY, { telegramBotUsername: 'sinov_bot' });
    await settings.updateSettings({ packageCode: '1501319' });
    const c = await ds.getRepository(Company).findOneByOrFail({ id: COMPANY });
    expect(c).toMatchObject({
      name: 'Test',
      telegramBotUsername: 'sinov_bot',
      rahmatPackageCode: '1501319',
    });
  });

  it('super admin yopsa bo‘lim ham, tugma ham yo‘qoladi; yo‘ldagi to‘lov baribir qabul qilinadi', async () => {
    const repo = ds.getRepository(Company);
    const companies = Object.assign(
      Object.create(CompaniesService.prototype) as CompaniesService,
      {
        companyRepo: repo,
        companyAccess: { invalidate: () => undefined },
        domainAudit: { record: async () => undefined },
      },
    );
    const { link, invoice } = await openLink((await makeOrder(19_000)).id);

    await companies.update(COMPANY, { rahmatAllowed: false });
    expect(await settings.getSettings()).toMatchObject({
      available: false,
      enabled: false,
      hasSecretKey: true,
    });
    await expect(settings.updateSettings({ enabled: true })).rejects.toThrow(
      'hali ochilmagan',
    );
    expect((await callback(invoice)).success).toBe(true);
    expect((await payment(link.paymentId)).status).toBe(
      PaymentStatus.COMPLETED,
    );

    // Ochish rahbar o'rniga yoqmaydi — u o'zi yoqadi.
    await companies.update(COMPANY, { rahmatAllowed: true });
    expect(await settings.getSettings()).toMatchObject({
      available: true,
      enabled: false,
    });
    expect((await settings.updateSettings({ enabled: true })).ready).toBe(true);
  });

  it('tarmoq himoyasi rad etsa — ayb kalitda emasligi aytiladi', async () => {
    remote.blocked = true;
    await expect(settings.check()).rejects.toThrow('serveriga ruxsat bermadi');
    remote.blocked = false;
    await expect(settings.check()).resolves.toEqual({ ok: true });
  });
});
