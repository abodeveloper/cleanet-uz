import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { SmsBalanceEntry } from '../../entities/sms-balance-entry.entity';
import { SmsMessage } from '../../entities/sms-message.entity';
import { SmsTopup } from '../../entities/sms-topup.entity';
import {
  FREE_LOGIN_CODES_MONTHLY_MAX,
  PROMO_SERVICE_KEEP,
} from '../sms-balance/sms-balance-rules';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
import { CustomerSmsService } from './customer-sms.service';

/**
 * Mijoz SMS qoidalari haqiqiy bazada: korxona o'chirgan bo'lsa yo'q,
 * navbat qayta ursa ikkinchi pullik SMS yo'q, chegarada iz `limit` bilan.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_customer_sms`,
};
const COMPANY = '88888888-8888-8888-8888-888888888880';
let ds: DataSource;
let service: CustomerSmsService;
let limit = 300;
/** Tarif chegarasi (`CompanyFeaturesService.limits`); `null` — tarif bermagan. */
let planSms: number | null = null;
let platformOn = true;
let balance: SmsBalanceService;
/** `status_by_id` javobi (provider id → xom JSON). */
const eskizStatus = new Map<string, unknown>();

const input = (dedupeKey: string | null, segments = 1) => ({
  companyId: COMPANY,
  kind: 'ready' as const,
  phone: '+998901112233',
  orderId: null,
  dedupeKey,
  segments,
});

beforeAll(async () => {
  const admin = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await admin.initialize();
  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (exists.length === 0)
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  const companies = ds.getRepository(Company);
  await companies.save(companies.create({ id: COMPANY, name: 'Sinov' }));
  const eskiz = {
    isConfigured: async () => true,
    statusById: async (id: string) => eskizStatus.get(id) ?? null,
  };
  const platform = {
    getSmsMonthlyCompanyLimit: async () => limit,
    isSmsEnabled: async () => platformOn,
    getSmsBalanceConfig: async () => ({
      markupPct: 20,
      topupMin: 1000,
      serviceReserve: 0,
      topupEnabled: false,
      partPrice: 370,
      servicePartPrice: 370,
      promoGift: 20000,
    }),
    isClickCheckoutReady: async () => false,
  };
  balance = new SmsBalanceService(
    ds.getRepository(SmsTopup),
    ds.getRepository(SmsBalanceEntry),
    companies,
    platform as never,
    { record: async () => undefined } as never,
    { get: () => undefined } as never,
  );
  service = new CustomerSmsService(
    ds.getRepository(SmsMessage),
    companies,
    platform as never,
    eskiz as never,
    balance,
    { customerChannels: async () => ({ serve: true, newWork: true }) } as never,
    {
      has: async () => true,
      withPlan: async (_c: string, s: unknown) => s,
      assert: async () => undefined,
      limits: async () => ({ aiMonthlyUsd: null, smsMonthlyLimit: planSms }),
    } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  await ds.getRepository(SmsMessage).clear();
  await ds.getRepository(SmsBalanceEntry).clear();
  eskizStatus.clear();
  limit = 300;
  planSms = null;
  platformOn = true;
  await ds.getRepository(Company).update(
    { id: COMPANY },
    {
      smsAllowed: true,
      smsMonthlyLimit: null,
      customerSmsGroups: null,
      customerSmsAlsoTelegram: false,
      smsName: null,
      smsBilling: 'included',
      smsMarkupPct: null,
    },
  );
});

it('korxona yoqmagan — SMS yo‘q, iz ham yo‘q', async () => {
  await service.setEnabled(COMPANY, false);
  expect(await service.claim(input('a:sms:1'))).toBeNull();
  expect(await ds.getRepository(SmsMessage).count()).toBe(0);
});

it('bir hodisa — bitta SMS (navbat qayta ursa ikkinchisi yo‘q)', async () => {
  await service.setEnabled(COMPANY, true);
  const first = await service.claim(input('b:sms:1'));
  expect(first).not.toBeNull();
  await service.finish(first!, 'sent', 'e1', null);
  expect(await service.claim(input('b:sms:1'))).toBeNull();
  expect(await ds.getRepository(SmsMessage).count()).toBe(1);
  // Kalitsiz (scheduler) — har biri alohida.
  expect(await service.claim(input(null))).not.toBeNull();
  expect(await service.claim(input(null))).not.toBeNull();
});

it('tekin qism QISMLAR bo‘yicha; tugab balans bo‘lmasa iz `no_balance`, SMS yo‘q', async () => {
  await service.setEnabled(COMPANY, true);
  limit = 3;
  const a = await service.claim(input('c:1', 2));
  await service.finish(a!, 'sent', 'e', null);
  const b = await service.claim(input('c:2', 1));
  await service.finish(b!, 'sent', 'e', null);
  expect(await service.usedThisMonth(COMPANY)).toBe(3);
  expect(await service.claim(input('c:3'))).toBeNull();
  const rows = await ds
    .getRepository(SmsMessage)
    .find({ where: { dedupeKey: 'c:3' } });
  expect(rows[0]?.status).toBe('no_balance');
  const view = await service.overview(COMPANY);
  expect(view).toMatchObject({ enabled: true, used: 3, limit: 3, notSent: 1 });
});

it('yiqilgan SMS chegarani yemaydi', async () => {
  await service.setEnabled(COMPANY, true);
  limit = 1;
  const a = await service.claim(input('d:1'));
  await service.finish(a!, 'failed', null, 'Balans yo‘q');
  expect(await service.usedThisMonth(COMPANY)).toBe(0);
  expect(await service.claim(input('d:2'))).not.toBeNull();
});

it('voz kechgan mijozga SMS yo‘q (Eskiz shartnomasi 2.6), iz `opted_out`', async () => {
  await service.setEnabled(COMPANY, true);
  const customers = ds.getRepository(Customer);
  await customers.save(
    customers.create({
      companyId: COMPANY,
      fullName: 'Voz kechgan',
      phoneNumber: '+998909998877',
      phoneNumber2: '+998901112233',
      smsOptOut: true,
    }),
  );
  // Qo'shimcha raqam bo'yicha ham tanilsin.
  expect(await service.claim(input('e:1'))).toBeNull();
  const row = await ds
    .getRepository(SmsMessage)
    .findOneByOrFail({ dedupeKey: 'e:1' });
  expect(row.status).toBe('opted_out');
  expect(await service.usedThisMonth(COMPANY)).toBe(0);
});

describe('SMS boshqaruvi: platforma, ruxsat, guruhlar, alohida chegara', () => {
  // Boshqa testdagi «voz kechgan» mijoz raqamidan farqli raqam.
  beforeEach(async () => {
    await service.setEnabled(COMPANY, true);
  });

  it('platforma o‘chirgichi — hech qaysi korxonaga SMS yo‘q, iz ham yo‘q', async () => {
    platformOn = false;
    expect(await service.claim(input('p:sms:1'))).toBeNull();
    expect(await ds.getRepository(SmsMessage).count()).toBe(0);
    expect((await service.overview(COMPANY)).off).toBe('platform');
    expect(await service.webLoginAvailable(COMPANY)).toBe(false);
  });

  it('super admin ruxsat bermagan — SMS yo‘q va korxona yoqa olmaydi', async () => {
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { smsAllowed: false });
    expect(await service.claim(input('n:sms:1'))).toBeNull();
    expect((await service.overview(COMPANY)).off).toBe('not_allowed');
    await expect(service.setEnabled(COMPANY, true)).rejects.toThrow('Cleanet');
  });

  it('korxona tanlamagan guruh yuborilmaydi, qolgani ketadi', async () => {
    await service.setGroups(COMPANY, ['money']);
    expect(await service.claim(input('g:sms:1'))).toBeNull(); // ready — order guruhi
    expect(
      await service.claim({
        ...input('g:sms:2'),
        phone: '+998935554433',
        kind: 'debt',
      }),
    ).not.toBeNull();
    expect(await service.webLoginAvailable(COMPANY)).toBe(false);
    // Hammasi tanlansa — bazada null (standart, keyin qo'shilgan guruh ham yoqiq).
    await service.setGroups(COMPANY, ['order', 'schedule', 'money', 'codes']);
    const row = await ds
      .getRepository(Company)
      .findOneByOrFail({ id: COMPANY });
    expect(row.customerSmsGroups).toBeNull();
  });

  it('korxonaga alohida chegara platformanikidan ustun', async () => {
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { smsMonthlyLimit: 1 });
    expect(
      await service.claim({ ...input('l:sms:1'), phone: '+998935554433' }),
    ).not.toBeNull();
    expect(
      await service.claim({ ...input('l:sms:2'), phone: '+998935554433' }),
    ).toBeNull();
    const o = await service.overview(COMPANY);
    expect(o.limit).toBe(1);
    expect(o.limitOwn).toBe(true);
    // 0 — cheklanmagan.
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { smsMonthlyLimit: 0 });
    expect(
      await service.claim({ ...input('l:sms:3'), phone: '+998935554433' }),
    ).not.toBeNull();
  });

  it('tarif chegarasi: platformanikidan ustun, alohidasi tarifdan ustun, tannarxda yo‘q', async () => {
    planSms = 1;
    expect(
      await service.claim({ ...input('p:sms:1'), phone: '+998935554433' }),
    ).not.toBeNull();
    expect(
      await service.claim({ ...input('p:sms:2'), phone: '+998935554433' }),
    ).toBeNull();
    let o = await service.overview(COMPANY);
    expect(o).toMatchObject({
      limit: 1,
      limitOwn: false,
      limitSource: 'plan',
      planLimit: 1,
    });
    // Korxonaga alohida — tarifdan ustun.
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { smsMonthlyLimit: 5 });
    expect(
      await service.claim({ ...input('p:sms:3'), phone: '+998935554433' }),
    ).not.toBeNull();
    o = await service.overview(COMPANY);
    expect(o).toMatchObject({
      limit: 5,
      limitOwn: true,
      limitSource: 'company',
    });
    // Tannarx rejimida chegara yo'q — tarif ham buni o'zgartirmaydi.
    await ds
      .getRepository(Company)
      .update(
        { id: COMPANY },
        { smsMonthlyLimit: null, smsBilling: 'at_cost' },
      );
    expect((await service.policy(COMPANY)).limit).toBe(0);
  });
});

describe('Telegramdagi mijozga SMS — korxona tanlaydi', () => {
  const tg = (key: string, hasTelegram: boolean) => ({
    ...input(key),
    phone: '+998935554433',
    hasTelegram,
  });

  beforeEach(async () => {
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { customerSmsEnabled: true });
  });

  it('standart: botda yetib borgan xabarga SMS yo‘q, iz ham yo‘q', async () => {
    expect(await service.claim(tg('t:1', true))).toBeNull();
    expect(await ds.getRepository(SmsMessage).count()).toBe(0);
    expect(await service.claim(tg('t:2', false))).not.toBeNull();
  });

  it('«hammaga» tanlansa Telegramdagi mijozga ham SMS ketadi', async () => {
    await service.setAlsoTelegram(COMPANY, true);
    expect(await service.claim(tg('t:3', true))).not.toBeNull();
    expect((await service.overview(COMPANY)).alsoTelegram).toBe(true);
  });
});

describe('Kod SMS — BITTA platforma shabloni (korxona nomi o‘zgaruvchan)', () => {
  beforeEach(async () => {
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { customerSmsEnabled: true, smsName: null });
  });
  const code = (key: string) => ({
    ...input(key),
    kind: 'login_code' as const,
    phone: '+998935554433',
  });

  it('kod SMS darhol ketadi va brauzerdan SMS bilan kirish ochiq', async () => {
    expect(await service.claim(code('k:1'))).not.toBeNull();
    expect(await service.webLoginAvailable(COMPANY)).toBe(true);
  });

  it('«Kirish kodlari» guruhi tanlanmagan — kod SMS yo‘q, kirish yopiq', async () => {
    await service.setGroups(COMPANY, ['order']);
    expect(await service.claim(code('k:2'))).toBeNull();
    expect(await service.webLoginAvailable(COMPANY)).toBe(false);
  });

  it('qisqa nom saqlanadi; yaroqsiz — rad', async () => {
    await service.setSmsName(COMPANY, 'Chistkachi');
    const overview = await service.overview(COMPANY);
    expect(overview.smsName).toBe('Chistkachi');
    expect(overview.smsNameShown).toBe('Chistkachi');
    await expect(service.setSmsName(COMPANY, 'Чистка')).rejects.toMatchObject({
      response: { code: 'SMS_NAME_INVALID' },
    });
  });
});

describe('tannarx rejimi (`sms_billing = at_cost`)', () => {
  const admin = { userId: '88888888-8888-8888-8888-888888888881' } as never;
  // Yuqoridagi testlar asosiy raqamni «voz kechgan» qilgan — boshqa raqam.
  const at = (key: string, segments = 1) => ({
    ...input(key, segments),
    phone: '+998907770000',
  });
  const entries = (ref: string) =>
    ds
      .getRepository(SmsBalanceEntry)
      .find({ where: { ref }, order: { createdAt: 'ASC' } });

  beforeEach(async () => {
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { smsBilling: 'at_cost' });
    await service.setEnabled(COMPANY, true);
  });

  it('chegara yo‘q; har SMS taxmin band qiladi, Eskiz narxi bilan yakunlanadi', async () => {
    limit = 1;
    await balance.manualAdjust(COMPANY, 10_000, 'sinov', admin);
    const a = await service.claim(at('t:1', 2));
    await service.finish(a!, 'sent', 'e-a', null);
    const b = await service.claim(at('t:2', 1));
    expect(b).not.toBeNull(); // oylik chegara (1) bu rejimda amal qilmaydi
    await service.finish(b!, 'sent', 'e-b', null);
    // 2 qism × 370 + 1 × 370 band
    expect(await balance.balance(COMPANY)).toBe(10_000 - 1110);

    // Navbat qayta ursa — qator yo'q, ikkinchi yechim yo'q.
    expect(await service.claim(at('t:1', 2))).toBeNull();
    expect(await balance.balance(COMPANY)).toBe(10_000 - 1110);

    // Holat hali oraliq — narx olinmaydi; yakuniy holatda total_price.
    eskizStatus.set('e-a', { data: { status: 'TRANSMTD', total_price: 0 } });
    eskizStatus.set('e-b', { data: { status: 'DELIVERED', total_price: 120 } });
    await ds.query(
      `UPDATE sms_messages SET created_at = now() - interval '10 minutes'`,
    );
    await service.settleServiceCosts();
    expect(await balance.balance(COMPANY)).toBe(10_000 - 740 - 120);
    eskizStatus.set('e-a', {
      data: { status: 'DELIVERED', price: 125, parts_count: 2 },
    });
    await service.settleServiceCosts();
    expect(await balance.balance(COMPANY)).toBe(10_000 - 250 - 120);
    const view = await balance.overview(COMPANY);
    expect(view.serviceThisMonth).toEqual({ count: 2, spent: 370 });
    // Tarixda har SMS qatori yo'q — faqat to'ldirish.
    expect(view.history.map((h) => h.kind)).toEqual(['service', 'topup']);
    expect(view).not.toHaveProperty('markupPct'); // rahbarga foiz ketmaydi
    expect((await balance.overview(COMPANY, true)).markupPct).toBe(0);
  });

  it('balans yetmasa — SMS ketmaydi, iz `no_balance`', async () => {
    await balance.manualAdjust(COMPANY, 500, 'sinov', admin);
    expect(await service.claim(at('n:1', 2))).toBeNull();
    const row = await ds
      .getRepository(SmsMessage)
      .findOneByOrFail({ dedupeKey: 'n:1' });
    expect(row.status).toBe('no_balance');
    expect(await balance.balance(COMPANY)).toBe(500);
    expect(await service.overview(COMPANY)).toMatchObject({
      billing: 'at_cost',
      balance: 500,
      noBalance: 1,
      notSent: 1,
    });
  });

  it('Eskiz aniq rad etsa yoki sozlanmagan — pul qaytadi; noaniq xatoda taxmin qoladi', async () => {
    await balance.manualAdjust(COMPANY, 5_000, 'sinov', admin);
    const r = await service.claim(at('r:1'));
    await service.finish(r!, 'failed', null, '400', { rejected: true });
    const n = await service.claim(at('r:2'));
    await service.finish(n!, 'not_configured', null, null);
    expect(await balance.balance(COMPANY)).toBe(5_000);
    const u = await service.claim(at('r:3'));
    await service.finish(u!, 'failed', null, 'timeout');
    expect(await balance.balance(COMPANY)).toBe(5_000 - 370);
    expect((await entries(`sms:${u!.id}`)).map((e) => e.kind)).toEqual([
      'reserve',
      'settle',
    ]);
    // Qayta yakunlash yo'q.
    await service.settleServiceCosts();
    expect(await balance.balance(COMPANY)).toBe(5_000 - 370);
  });

  it('narx kelmasa — muddatdan keyin taxmin yakuniy bo‘ladi', async () => {
    await balance.manualAdjust(COMPANY, 5_000, 'sinov', admin);
    const a = await service.claim(at('g:1'));
    await service.finish(a!, 'sent', 'e-g', null);
    await ds.query(
      `UPDATE sms_messages SET created_at = now() - interval '80 hours'`,
    );
    await service.settleServiceCosts();
    const row = await ds
      .getRepository(SmsMessage)
      .findOneByOrFail({ dedupeKey: 'g:1' });
    expect(Number(row.cost)).toBe(370);
    // Haqiqiy narx kelmadi — tannarx yozilmaydi («SMS xizmati» ustamadan taxmin qiladi).
    expect(row.eskizCost).toBeNull();
    expect(await balance.balance(COMPANY)).toBe(5_000 - 370);
  });

  it('natijasiz qolgan (`finish` kelmagan) SMS — yopiladi, taxmin yakuniy', async () => {
    await balance.manualAdjust(COMPANY, 5_000, 'sinov', admin);
    const old = await service.claim(at('s:1'));
    const fresh = await service.claim(at('s:2'));
    expect(old && fresh).toBeTruthy();
    await ds.query(
      `UPDATE sms_messages SET created_at = now() - interval '3 hours' WHERE id = $1`,
      [old!.id],
    );
    expect(await service.closeStuck()).toBe(1);
    const row = await ds
      .getRepository(SmsMessage)
      .findOneByOrFail({ id: old!.id });
    expect(row.status).toBe('failed');
    expect(Number(row.cost)).toBe(370);
    expect((await entries(`sms:${old!.id}`)).map((e) => e.kind)).toEqual([
      'reserve',
      'settle',
    ]);
    // Yangisi tegilmaydi; qayta yurganda hech narsa o'zgarmaydi.
    expect(
      (await ds.getRepository(SmsMessage).findOneByOrFail({ id: fresh!.id }))
        .status,
    ).toBe('pending');
    expect(await service.closeStuck()).toBe(0);
    expect(await balance.balance(COMPANY)).toBe(5_000 - 370 - 370);
  });

  it('`included` rejimida pul olinmaydi, chegara amal qiladi', async () => {
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { smsBilling: 'included' });
    const a = await service.claim(at('i:1'));
    expect(a).toMatchObject({ id: expect.any(String) });
    expect(a!.charged).toBeUndefined();
    expect(await ds.getRepository(SmsBalanceEntry).count()).toBe(0);
  });
});

describe('tekin qism tugagach — balansdan (2026-12-05)', () => {
  const admin = { userId: '88888888-8888-8888-8888-888888888882' } as never;
  const at = (key: string, segments = 1) => ({
    ...input(key, segments),
    phone: '+998907770001',
  });
  const code = (key: string) => ({ ...at(key), kind: 'login_code' as const });
  const billed = async (key: string) =>
    (await ds.getRepository(SmsMessage).findOneByOrFail({ dedupeKey: key }))
      .billed;

  beforeEach(async () => {
    await service.setEnabled(COMPANY, true);
    limit = 1;
  });

  it('avval tekin, keyin balansdan ustama bilan; yakunda ham ustama', async () => {
    await balance.manualAdjust(COMPANY, 10_000, 'sinov', admin);
    const a = await service.claim(at('q:1'));
    expect(a!.charged).toBeUndefined();
    await service.finish(a!, 'sent', 'e-q1', null);
    expect(await billed('q:1')).toBe('quota');

    const b = await service.claim(at('q:2'));
    expect(b).toMatchObject({ charged: true });
    await service.finish(b!, 'sent', 'e-q2', null);
    expect(await billed('q:2')).toBe('balance');
    // 370 × 1,2 = 444 band
    expect(await balance.balance(COMPANY)).toBe(10_000 - 444);

    // Haqiqiy narx 150 → 150 × 1,2 = 180 yechiladi (ustama yakunda HAM).
    eskizStatus.set('e-q2', {
      data: { status: 'DELIVERED', total_price: 150 },
    });
    await ds.query(
      `UPDATE sms_messages SET created_at = now() - interval '10 minutes'`,
    );
    await service.settleServiceCosts();
    expect(await balance.balance(COMPANY)).toBe(10_000 - 180);
    const row = await ds
      .getRepository(SmsMessage)
      .findOneByOrFail({ dedupeKey: 'q:2' });
    expect(Number(row.cost)).toBe(180);
    // Eskiz tannarxi alohida — Cleanet daromadi = 180 − 150.
    expect(Number(row.eskizCost)).toBe(150);
    expect(await service.overview(COMPANY)).toMatchObject({
      paidBy: { quota: 1, balance: 1, cleanet: 0 },
    });
  });

  it('korxonaning o‘z ustamasi platformanikidan ustun (0 ham)', async () => {
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { smsMarkupPct: 0 });
    await balance.manualAdjust(COMPANY, 10_000, 'sinov', admin);
    await service.finish(
      (await service.claim(at('m:1')))!,
      'sent',
      'e-m1',
      null,
    );
    await service.claim(at('m:2'));
    expect(await balance.balance(COMPANY)).toBe(10_000 - 370);
  });

  it('balans yo‘q: kirish kodi baribir ketadi (Cleanet), oddiy SMS — `no_balance`', async () => {
    await service.finish(
      (await service.claim(at('k:1')))!,
      'sent',
      'e-k1',
      null,
    );
    expect(await service.claim(at('k:2'))).toBeNull();
    expect(
      (await ds.getRepository(SmsMessage).findOneByOrFail({ dedupeKey: 'k:2' }))
        .status,
    ).toBe('no_balance');
    const c = await service.claim(code('k:3'));
    expect(c).not.toBeNull();
    expect(c!.charged).toBeUndefined();
    expect(await billed('k:3')).toBe('cleanet');
    expect(await balance.balance(COMPANY)).toBe(0);
  });

  it('Cleanet to‘laydigan kodlarga oylik tormoz', async () => {
    await service.finish(
      (await service.claim(at('f:0')))!,
      'sent',
      'e-f0',
      null,
    );
    await ds.query(
      `INSERT INTO sms_messages (company_id, kind, phone_tail, status, segments, billed)
       SELECT $1, 'login_code', '0000', 'sent', 1, 'cleanet' FROM generate_series(1, $2)`,
      [COMPANY, FREE_LOGIN_CODES_MONTHLY_MAX],
    );
    expect(await service.claim(code('f:1'))).toBeNull();
  });

  it('aksiya sovg‘asi: bir marta, zaxira faqat o‘z puli kirgach', async () => {
    const GIFT_CO = '88888888-8888-8888-8888-888888888889';
    await ds
      .getRepository(Company)
      .save(
        ds
          .getRepository(Company)
          .create({ id: GIFT_CO, name: 'Sovg‘a', customerSmsEnabled: true }),
      );
    limit = 300;
    const [a, b] = await Promise.all([
      balance.grantPromoGift(GIFT_CO),
      balance.grantPromoGift(GIFT_CO),
    ]);
    expect(a + b).toBe(20000);
    expect(await balance.grantPromoGift(GIFT_CO)).toBe(0);
    expect(await balance.balance(GIFT_CO)).toBe(20000);
    // Faqat sovg'a — zaxira yo'q, butun sovg'a aksiyaga.
    expect(await service.promoKeep(GIFT_CO)).toBe(0);
    await balance.manualAdjust(GIFT_CO, 100000, 'naqd to‘lov', {
      userId: '88888888-8888-8888-8888-888888888800',
    } as never);
    expect(await service.promoKeep(GIFT_CO)).toBe(PROMO_SERVICE_KEEP);
  });

  it('aksiya zaxirasi: tekin qism cheklangan bo‘lsa bor, cheklanmagan bo‘lsa yo‘q', async () => {
    // Zaxira korxona o'z pulini kiritgandagina (`hasPaidIn`).
    await balance.manualAdjust(COMPANY, 1000, 'sinov to‘lovi', {
      userId: '88888888-8888-8888-8888-888888888800',
    } as never);
    expect(await service.promoKeep(COMPANY)).toBe(PROMO_SERVICE_KEEP);
    limit = 0;
    expect(await service.promoKeep(COMPANY)).toBe(0);
  });
});

it('«Avtomatik xabarlar»: botdagi faol mijozlar va SMS namunalari', async () => {
  const customers = ds.getRepository(Customer);
  const before = (await service.overview(COMPANY)).telegram;
  await customers.save([
    customers.create({
      companyId: COMPANY,
      fullName: 'Botda',
      phoneNumber: '+998905550001',
      telegramChatId: '777',
    }),
    customers.create({
      companyId: COMPANY,
      fullName: 'Botsiz',
      phoneNumber: '+998905550002',
    }),
    customers.create({
      companyId: COMPANY,
      fullName: 'Nofaol',
      phoneNumber: '+998905550003',
      telegramChatId: '778',
      isActive: false,
    }),
  ]);
  const view = await service.overview(COMPANY);
  expect(view.telegram.customers).toBe(before.customers + 2);
  expect(view.telegram.inBot).toBe(before.inBot + 1);
  expect(view.telegram.botConnected).toBe(false);
  expect(Object.keys(view.samples)).toEqual(
    expect.arrayContaining([
      'customer_pickup',
      'customer_ready',
      'customer_status',
    ]),
  );
});
