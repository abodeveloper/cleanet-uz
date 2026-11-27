import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { SmsMessage } from '../../entities/sms-message.entity';
import { CompanySmsTemplate } from '../../entities/company-sms-template.entity';
import { CompanySmsTemplatesService } from './company-sms-templates.service';
import type { EskizTemplate } from './eskiz-sms.util';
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
let templates: CompanySmsTemplatesService;
/** Eskiz'dagi shablonlar va unga yuborilganlar (soxta). */
let eskizList: EskizTemplate[] = [];
let submitted: string[] = [];
let limit = 300;
let platformOn = true;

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
    listTemplates: async () => eskizList,
    submitTemplate: async (text: string) => {
      submitted.push(text);
      return true;
    },
  };
  templates = new CompanySmsTemplatesService(
    ds.getRepository(CompanySmsTemplate),
    companies,
    eskiz as never,
  );
  service = new CustomerSmsService(
    ds.getRepository(SmsMessage),
    companies,
    { getSmsMonthlyCompanyLimit: async () => limit, isSmsEnabled: async () => platformOn } as never,
    eskiz as never,
    templates,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  await ds.getRepository(SmsMessage).clear();
  limit = 300;
  platformOn = true;
  await ds.getRepository(Company).update(
    { id: COMPANY },
    {
      smsAllowed: true,
      smsMonthlyLimit: null,
      customerSmsGroups: null,
      customerSmsAlsoTelegram: false,
      smsName: null,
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

it('oylik chegara QISMLAR bo‘yicha; tugasa iz `limit`, SMS yo‘q', async () => {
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
  expect(rows[0]?.status).toBe('limit');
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
    await ds.getRepository(Company).update({ id: COMPANY }, { smsAllowed: false });
    expect(await service.claim(input('n:sms:1'))).toBeNull();
    expect((await service.overview(COMPANY)).off).toBe('not_allowed');
    await expect(service.setEnabled(COMPANY, true)).rejects.toThrow('Cleanet');
  });

  it('korxona tanlamagan guruh yuborilmaydi, qolgani ketadi', async () => {
    await service.setGroups(COMPANY, ['money']);
    expect(await service.claim(input('g:sms:1'))).toBeNull(); // ready — order guruhi
    expect(
      await service.claim({ ...input('g:sms:2'), phone: '+998935554433', kind: 'debt' }),
    ).not.toBeNull();
    expect(await service.webLoginAvailable(COMPANY)).toBe(false);
    // Hammasi tanlansa — bazada null (standart, keyin qo'shilgan guruh ham yoqiq).
    await service.setGroups(COMPANY, ['order', 'schedule', 'money', 'codes']);
    const row = await ds.getRepository(Company).findOneByOrFail({ id: COMPANY });
    expect(row.customerSmsGroups).toBeNull();
  });

  it('korxonaga alohida chegara platformanikidan ustun', async () => {
    await ds.getRepository(Company).update({ id: COMPANY }, { smsMonthlyLimit: 1 });
    expect(await service.claim({ ...input('l:sms:1'), phone: '+998935554433' })).not.toBeNull();
    expect(await service.claim({ ...input('l:sms:2'), phone: '+998935554433' })).toBeNull();
    const o = await service.overview(COMPANY);
    expect(o.limit).toBe(1);
    expect(o.limitOwn).toBe(true);
    // 0 — cheklanmagan.
    await ds.getRepository(Company).update({ id: COMPANY }, { smsMonthlyLimit: 0 });
    expect(await service.claim({ ...input('l:sms:3'), phone: '+998935554433' })).not.toBeNull();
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

describe('Kod SMS — korxonaning o‘z shabloni (nom qotirilgan)', () => {
  beforeEach(async () => {
    await ds.getRepository(CompanySmsTemplate).clear();
    eskizList = [];
    submitted = [];
    await ds.getRepository(Company).update({ id: COMPANY }, { customerSmsEnabled: true });
  });

  const code = (key: string) => ({
    ...input(key),
    kind: 'login_code' as const,
    phone: '+998935554433',
  });

  it('shablon tasdiqlanmaguncha kod SMS yo‘q va brauzerdan SMS bilan kirish yopiq', async () => {
    expect(await service.claim(code('k:1'))).toBeNull();
    expect(await service.webLoginAvailable(COMPANY)).toBe(false);
    // Oddiy SMS (buyurtma holati) bunga bog'liq emas.
    expect(await service.claim({ ...input('k:2'), phone: '+998935554433' })).not.toBeNull();
  });

  it('sync: qisqa nomsiz yuborilmaydi; nom bilan ketadi; Eskiz tasdiqlagach SMS ochiladi', async () => {
    await templates.sync(COMPANY);
    expect(submitted).toHaveLength(0);
    await service.setSmsName(COMPANY, 'Sinov');
    expect(submitted).toHaveLength(2);
    expect(submitted[0]).toMatch(/^Sinov: shaxsiy kabinetingizga kirish uchun tasdiqlash kodi 0000\./);
    expect((await templates.listFor(COMPANY)).map((t) => t.state)).toEqual([
      'moderation',
      'moderation',
    ]);
    // Matn o'zgarmagan — qayta yuborilmaydi.
    await templates.sync(COMPANY);
    expect(submitted).toHaveLength(2);

    eskizList = [
      { id: 1, template: '', originalText: submitted[0], status: 'service' },
      { id: 2, template: '', originalText: submitted[1], status: 'inproccess' },
    ];
    await templates.refresh();
    const states = await templates.listFor(COMPANY);
    expect(states.map((t) => [t.kind, t.state])).toEqual([
      ['login_code', 'approved'],
      ['family_code', 'in_process'],
    ]);
    expect(await service.claim(code('k:3'))).not.toBeNull();
    expect(await service.claim({ ...code('k:4'), kind: 'family_code' })).toBeNull();
    expect(await service.webLoginAvailable(COMPANY)).toBe(true);
  });

  it('qisqa nom: shablon shu nom bilan; o‘zgarsa qayta yuboriladi; yaroqsiz — rad', async () => {
    await service.setSmsName(COMPANY, 'Chistkachi');
    expect(submitted.some((t) => t.startsWith('Chistkachi: shaxsiy kabinetingizga'))).toBe(true);
    const overview = await service.overview(COMPANY);
    expect(overview.smsName).toBe('Chistkachi');
    expect(overview.smsNameShown).toBe('Chistkachi');
    await expect(service.setSmsName(COMPANY, 'Чистка')).rejects.toMatchObject({
      response: { code: 'SMS_NAME_INVALID' },
    });
    // Nom o'chirilsa asosiy nom bilan shablon YUBORILMAYDI.
    const before = submitted.length;
    await service.setSmsName(COMPANY, '');
    expect(submitted.length).toBe(before);
  });

  it('nom o‘zgarsa: yangisi tasdiqlanguncha kod eski tasdiqlangan nom bilan ketadi', async () => {
    await service.setSmsName(COMPANY, 'Sinov');
    eskizList = [{ id: 1, template: '', originalText: submitted[0], status: 'service' }];
    await templates.refresh();
    expect(await templates.senderName(COMPANY, 'login_code')).toBe('Sinov');

    await service.setSmsName(COMPANY, 'Chistkachi');
    expect((await templates.listFor(COMPANY))[0].state).toBe('moderation');
    // Yangi nom tekshiruvda — kirish yopilmaydi, eski nom ishlatiladi.
    expect(await templates.senderName(COMPANY, 'login_code')).toBe('Sinov');
    expect(await service.webLoginAvailable(COMPANY)).toBe(true);
    expect(await service.claim(code('k:5'))).not.toBeNull();

    // Yangisi rad etilsa ham eskisi qoladi.
    const fresh = submitted.find((t) => t.startsWith('Chistkachi: shaxsiy'))!;
    eskizList = [...eskizList, { id: 9, template: '', originalText: fresh, status: 'reject' }];
    await templates.refresh();
    expect(await templates.senderName(COMPANY, 'login_code')).toBe('Sinov');

    // Tasdiqlansa — yangi nom.
    eskizList = [...eskizList.slice(0, 1), { id: 9, template: '', originalText: fresh, status: 'service' }];
    await templates.refresh();
    expect(await templates.senderName(COMPANY, 'login_code')).toBe('Chistkachi');
  });

  it('yuborilgan, lekin Eskiz ro‘yxatida yo‘q — «topilmadi», qo‘lda qayta yuboriladi', async () => {
    await service.setSmsName(COMPANY, 'Sinov');
    eskizList = [];
    await templates.refresh();
    // 15 daqiqa o'tmagan — hali «moderatsiyada».
    expect((await templates.listFor(COMPANY))[0].state).toBe('moderation');
    await ds
      .getRepository(CompanySmsTemplate)
      .update({ companyId: COMPANY }, { submittedAt: new Date(Date.now() - 20 * 60_000) });
    await templates.refresh();
    expect((await templates.listFor(COMPANY))[0].state).toBe('missing');
    // Avtomatik qayta yuborilmaydi, «hozir yuborish» — ha.
    const before = submitted.length;
    await templates.sync(COMPANY);
    expect(submitted.length).toBe(before);
    await templates.sync(COMPANY, null, { force: true });
    expect(submitted.length).toBe(before + 2);
  });

  it('super admin «hozir yuborish»: rad etilgan shablon qayta ketadi', async () => {
    await service.setSmsName(COMPANY, 'Sinov');
    eskizList = [{ id: 7, template: '', originalText: submitted[0], status: 'reject' }];
    await templates.refresh();
    expect((await templates.listFor(COMPANY))[0].state).toBe('rejected');
    await templates.sync(COMPANY);
    expect(submitted).toHaveLength(2);
    await templates.sync(COMPANY, null, { force: true });
    expect(submitted).toHaveLength(3);
    expect((await templates.listFor(COMPANY))[0].state).toBe('moderation');
  });
});
