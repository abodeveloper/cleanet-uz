import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerAppCode } from '../../entities/customer-app-code.entity';
import { CustomerAppSession } from '../../entities/customer-app-session.entity';
import { SmsMessage } from '../../entities/sms-message.entity';
import { CustomerAppTgLogin } from '../../entities/customer-app-tg-login.entity';
import { KabinetWebLoginService } from '../telegram-bot/kabinet-web-login.service';
import { CustomerProfileService } from '../telegram-bot/customer-profile.service';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { CustomerAppLoginService } from './customer-app-login.service';
import { CustomerAppSessionsService } from './customer-app-sessions.service';
import type { CustomerAppContext } from './customer-app.service';
import { FAMILY_SWITCH } from '../customer-family/family-rules';
import { SmsCodeTemplatesService } from '../sms/sms-code-templates.service';

// «Yaqinlarni kuzatish» o'chiq (`FAMILY_SWITCH`) — bu specs kodni qaytarishga
// tayyor holda saqlaydi, shuning uchun bayroqni o'zi yoqadi.
beforeAll(() => {
  FAMILY_SWITCH.enabled = true;
});
afterAll(() => {
  FAMILY_SWITCH.enabled = false;
});


/**
 * Kabinetga brauzerdan SMS kod bilan kirish — haqiqiy bazada: javob hamma
 * raqamga bir xil, yangi raqam kod bilan ro'yxatdan o'tadi, Telegram
 * orqali kirish chiptasi, urinishlar chegarasi,
 * sessiya «Chiqish» va raqam o'zgarishi bilan o'ladi, oila kodi egasiga.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_kabinet_login`,
};
const COMPANY = '88888888-8888-8888-8888-888888888881';
const OTHER = '88888888-8888-8888-8888-888888888882';
let ds: DataSource;
let login: CustomerAppLoginService;
let sessions: CustomerAppSessionsService;
let webLogins: KabinetWebLoginService;
/** Eskiz'ga ketgan SMS'lar (matn) — kod shu yerdan olinadi. */
let sent: { to: string; text: string }[];
let tgSent: { to: string; text: string }[];
let familyAdded: { ownerId: string; requesterId: string }[];

const codeOf = (text: string) => /(\d{4})/.exec(text)?.[1] ?? '';
const customers = () => ds.getRepository(Customer);

async function makeCustomer(phone: string, name: string, extra: Partial<Customer> = {}) {
  return customers().save(
    customers().create({ companyId: COMPANY, fullName: name, phoneNumber: phone, ...extra }),
  );
}

beforeAll(async () => {
  const admin = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await admin.initialize();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB.database]);
  if (exists.length === 0) await admin.query(`CREATE DATABASE "${DB.database}"`);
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
  await companies.save(
    companies.create({
      id: COMPANY,
      name: 'Navoiy Gilam',
      customerSmsEnabled: true,
      customerPhone: '+998712005060',
      telegramBotToken: '1:abc',
      telegramBotUsername: 'navoiy_bot',
    }),
  );
  await companies.save(companies.create({ id: OTHER, name: 'Boshqa', customerSmsEnabled: false }));

  const eskiz = {
    isConfigured: async () => true,
    deliver: async (to: string, text: string) => {
      sent.push({ to, text });
      return { id: `e${sent.length}` };
    },
    // Eskiz faqat kirish kodini «Navoiy Gilam» nomi bilan tasdiqlagan (kod
    // boshqa raqam bilan yozilgan) — qolgan kod SMS'lari «Cleanet» bilan.
    listTemplates: async () => [
      {
        id: 1,
        template: '',
        originalText:
          'Navoiy Gilam ilovasiga kirish uchun tasdiqlash kodi 0000. Kodni hech kimga bermang.',
        status: 'service',
      },
    ],
  };
  const smsGate = new CustomerSmsService(
    ds.getRepository(SmsMessage),
    companies,
    { getSmsMonthlyCompanyLimit: async () => 300, isSmsEnabled: async () => true } as never,
    eskiz as never,
    {} as never,
    { customerChannels: async () => ({ serve: true, newWork: true }) } as never,
    { has: async () => true, withPlan: async (_c: string, s: unknown) => s, assert: async () => undefined, limits: async () => ({ aiMonthlyUsd: null, smsMonthlyLimit: null }) } as never,
  );
  sessions = new CustomerAppSessionsService(ds.getRepository(CustomerAppSession), customers());
  webLogins = new KabinetWebLoginService(ds.getRepository(CustomerAppTgLogin));
  const profile = new CustomerProfileService(customers(), { record: async () => undefined } as never);
  login = new CustomerAppLoginService(
    {
      applyVerifiedPhone: (cid: string, id: string, phone: string) =>
        profile.changePhone(cid, id, phone, { via: 'sms' }),
      signWeb: async (_c: string, sid: string, view: string) => `tok:${sid}:${view}`,
      assertOwnCard: (ctx: CustomerAppContext) => {
        if (ctx.family) throw new Error('family');
      },
    } as never,
    smsGate,
    eskiz as never,
    new SmsCodeTemplatesService(eskiz as never, companies),
    {
      sendMessage: async (to: string, text: string) => {
        tgSent.push({ to, text });
        return true;
      },
    } as never,
    {
      addByCustomer: async (_c: string, ownerId: string, requester: { id: string }) => {
        familyAdded.push({ ownerId, requesterId: requester.id });
        return { id: 'link' };
      },
    } as never,
    webLogins,
    ds.getRepository(CustomerAppCode),
    ds.getRepository(CustomerAppSession),
    companies,
    customers(),
    { has: async () => true, withPlan: async (_c: string, s: unknown) => s, assert: async () => undefined, limits: async () => ({ aiMonthlyUsd: null, smsMonthlyLimit: null }) } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  await login?.settled();
  sent = [];
  tgSent = [];
  familyAdded = [];
  await ds.query(
    'TRUNCATE customer_app_sessions, customer_app_codes, customer_app_tg_logins, sms_messages, customers CASCADE',
  );
});

const ctxOf = (selfId: string): CustomerAppContext => ({
  customerId: selfId,
  companyId: COMPANY,
  chatId: null,
  sessionId: null,
  selfId,
  family: false,
});

it('javob bazada bor-yo‘qligidan qat‘i nazar BIR XIL; yangi raqamga ham kod', async () => {
  await makeCustomer('+998901112233', 'Aziza');
  const known = await login.requestLoginCode(COMPANY, '90 111 22 33');
  const unknown = await login.requestLoginCode(COMPANY, '+998 93 000 00 00');
  await login.settled();
  expect(Object.keys(known).sort()).toEqual(Object.keys(unknown).sort());
  expect(known.phone).toBe('+998 90 *** ** 33');
  // 2026-11-26 dan yangi raqamga ham kod — u shu kod bilan ro'yxatdan o'tadi.
  expect(sent).toHaveLength(2);
  // Eskiz'da tasdiqlangan shablon: «<korxona> ilovasiga kirish uchun tasdiqlash kodi …».
  expect(sent[0].text).toMatch(/^Navoiy Gilam ilovasiga kirish uchun tasdiqlash kodi \d{4}\. Kodni hech kimga bermang\.$/);
  // Javobda kod yo'q.
  expect(JSON.stringify(known)).not.toContain(codeOf(sent[0].text));
  const rows = await ds.getRepository(CustomerAppCode).find();
  expect(rows.map((r) => r.channel).sort()).toEqual(['sms', 'sms']);
  // Sarf korxona hisobida.
  const sms = await ds.getRepository(SmsMessage).find();
  expect(sms).toHaveLength(2);
  expect(sms[0]).toMatchObject({ companyId: COMPANY, kind: 'login_code', status: 'sent' });
});

it('60 soniya ichida ikkinchi kod — rad', async () => {
  await makeCustomer('+998901112233', 'Aziza');
  await login.requestLoginCode(COMPANY, '+998901112233');
  await expect(login.requestLoginCode(COMPANY, '+998901112233')).rejects.toMatchObject({
    response: { code: 'CODE_COOLDOWN' },
  });
});

it('Telegramga ulangan kartaga kod botga (bepul), SMS emas', async () => {
  await makeCustomer('+998901112233', 'Aziza', { telegramChatId: '777' });
  await login.requestLoginCode(COMPANY, '+998901112233');
  await login.settled();
  expect(sent).toHaveLength(0);
  expect(tgSent[0].to).toBe('777');
  // Botda — o'z xabari: SMS nusxasi emas (qisqartirilgan nom, «@domen» yo'q).
  expect(tgSent[0].text).toContain('Kabinetga kirish kodi');
  expect(tgSent[0].text).not.toContain('@');
});

it('«SMS yubormaslik» belgili mijozga SMS yo‘q (iz opted_out), javob baribir bir xil', async () => {
  await makeCustomer('+998901112233', 'Aziza', { smsOptOut: true });
  const res = await login.requestLoginCode(COMPANY, '+998901112233');
  await login.settled();
  expect(res.ok).toBe(true);
  expect(sent).toHaveLength(0);
  const sms = await ds.getRepository(SmsMessage).find();
  expect(sms[0]?.status).toBe('opted_out');
});

it('«Mijozlarga SMS» o‘chiq korxonada brauzerdan kirish yo‘q', async () => {
  await expect(login.requestLoginCode(OTHER, '+998901112233')).rejects.toMatchObject({
    response: { code: 'WEB_LOGIN_OFF' },
  });
});

it('to‘g‘ri kod → sessiya; xato kodlar sanaladi, 5 tadan keyin to‘g‘risi ham o‘tmaydi', async () => {
  const c = await makeCustomer('+998901112233', 'Aziza');
  await login.requestLoginCode(COMPANY, '+998901112233');
  await login.settled();
  const code = codeOf(sent[0].text);
  const wrong = code === '1111' ? '2222' : '1111';
  await expect(login.verifyLogin(COMPANY, '+998901112233', wrong, null)).rejects.toThrow('Kod noto‘g‘ri');
  const ok = await login.verifyLogin(COMPANY, '+998901112233', code, 'Mozilla (iPhone) Safari/1');
  expect(ok.token).toMatch(/^tok:/);
  const session = await ds.getRepository(CustomerAppSession).findOneOrFail({ where: { customerId: c.id } });
  expect(session.deviceName).toBe('Safari · iPhone');
  // Bir martalik — ikkinchi marta o'tmaydi.
  await expect(login.verifyLogin(COMPANY, '+998901112233', code, null)).rejects.toThrow();

  // Urinishlar chegarasi.
  await ds.query('TRUNCATE customer_app_codes');
  await login.requestLoginCode(COMPANY, '+998901112233');
  await login.settled();
  const code2 = codeOf(sent[1].text);
  const bad = code2 === '1111' ? '2222' : '1111';
  for (let i = 0; i < 5; i++) {
    await expect(login.verifyLogin(COMPANY, '+998901112233', bad, null)).rejects.toThrow();
  }
  await expect(login.verifyLogin(COMPANY, '+998901112233', code2, null)).rejects.toThrow('Urinishlar tugadi');
});

it('yangi raqam: to‘g‘ri kod bilan ro‘yxatdan o‘tadi (ismsiz karta), xato kod — yo‘q', async () => {
  await login.requestLoginCode(COMPANY, '+998930000000');
  await login.settled();
  const row = await ds.getRepository(CustomerAppCode).findOneOrFail({ where: {} });
  expect(row.customerId).toBeNull();
  const code = codeOf(sent[0].text);
  const wrong = code === '1111' ? '2222' : '1111';
  await expect(login.verifyLogin(COMPANY, '+998930000000', wrong, null)).rejects.toThrow('Kod noto‘g‘ri');
  expect(await customers().count()).toBe(0);
  const ok = await login.verifyLogin(COMPANY, '+998930000000', code, null);
  expect(ok.isNew).toBe(true);
  const made = await customers().findOneOrFail({ where: { phoneNumber: '+998930000000' } });
  expect(made).toMatchObject({ companyId: COMPANY, nameUnknown: true, sourceNote: 'Kabinet (brauzer)' });
  const s = await ds.getRepository(CustomerAppSession).findOneOrFail({ where: { customerId: made.id } });
  await expect(sessions.assertOpen(COMPANY, s.id, made.id)).resolves.toBeUndefined();
});

it('Telegram orqali kirish: chipta → bot tanidi → brauzer sessiya oladi (bir marta)', async () => {
  const c = await makeCustomer('+998901112233', 'Aziza', { telegramChatId: '777' });
  const start = await login.telegramStart(COMPANY);
  expect(start.url).toBe(`https://t.me/navoiy_bot?start=wl_${start.nonce}`);
  expect(await login.telegramPoll(COMPANY, start.nonce, null)).toEqual({ status: 'pending' });
  // Bot: «Start» → chat yoziladi, ulangan mijoz — tayyor.
  expect(await webLogins.attachChat(COMPANY, start.nonce, '777')).toBe(true);
  expect(await webLogins.complete(COMPANY, '777', c.id)).toBe(1);
  const ok = await login.telegramPoll(COMPANY, start.nonce, 'Mozilla (iPhone) Safari/1');
  expect(ok).toMatchObject({ status: 'ready', companyName: 'Navoiy Gilam', isNew: false });
  // Bir martalik.
  expect(await login.telegramPoll(COMPANY, start.nonce, null)).toEqual({ status: 'expired' });
  // Boshqa korxona nomidan chipta ishlamaydi; botsiz korxonada yo'q.
  expect(await login.telegramPoll(OTHER, start.nonce, null)).toEqual({ status: 'expired' });
  await expect(login.telegramStart(OTHER)).rejects.toMatchObject({ response: { code: 'TG_LOGIN_OFF' } });
});

it('sessiya: «Chiqish» yoki raqam o‘zgarsa token o‘ladi', async () => {
  const c = await makeCustomer('+998901112233', 'Aziza');
  await login.requestLoginCode(COMPANY, '+998901112233');
  await login.settled();
  await login.verifyLogin(COMPANY, '+998901112233', codeOf(sent[0].text), null);
  const s = await ds.getRepository(CustomerAppSession).findOneOrFail({ where: { customerId: c.id } });
  await expect(sessions.assertOpen(COMPANY, s.id, c.id)).resolves.toBeUndefined();
  // Boshqa korxona nomidan — yo'q.
  await expect(sessions.assertOpen(OTHER, s.id, c.id)).rejects.toThrow();

  await customers().update({ id: c.id }, { phoneNumber: '+998905556677' });
  await expect(sessions.assertOpen(COMPANY, s.id, c.id)).rejects.toThrow();
  await customers().update({ id: c.id }, { phoneNumber: '+998901112233' });
  await expect(sessions.assertOpen(COMPANY, s.id, c.id)).resolves.toBeUndefined();

  await login.logout({ ...ctxOf(c.id), sessionId: s.id });
  await expect(sessions.assertOpen(COMPANY, s.id, c.id)).rejects.toThrow();
});

it('oila: kod karta EGASIGA botda boradi (SMS emas), kodni faqat so‘ragan odam ishlata oladi', async () => {
  const mother = await makeCustomer('+998931112233', 'Zuhra Karimova', { telegramChatId: '931' });
  const daughter = await makeCustomer('+998901112233', 'Aziza');
  const stranger = await makeCustomer('+998907778899', 'Begona');

  const res = await login.requestFamilyCode(ctxOf(daughter.id), '+998 93 111 22 33');
  expect(res.phone).toBe('+998 93 *** ** 33');
  expect(sent).toHaveLength(0);
  expect(tgSent[0].to).toBe('931');
  // So'rovchining ismi emas — raqamining oxiri (ism mijoz yozadigan matn).
  expect(tgSent[0].text).toContain('**-22-33 raqamli mijoz');
  expect(tgSent[0].text).not.toContain('Aziza');
  const code = /<code>(\d{4})<\/code>/.exec(tgSent[0].text)?.[1] ?? '';

  // Begona odam shu kod bilan ulana olmaydi.
  await expect(login.verifyFamily(ctxOf(stranger.id), '+998931112233', code)).rejects.toThrow();
  const ok = await login.verifyFamily(ctxOf(daughter.id), '+998931112233', code);
  expect(ok).toMatchObject({ ok: true, customerId: mother.id });
  expect(familyAdded).toEqual([{ ownerId: mother.id, requesterId: daughter.id }]);

  expect(await ds.getRepository(SmsMessage).count()).toBe(0);
});

it('oila: egasi botga ulanmagan — kod ketmaydi, SMS ham yo‘q', async () => {
  await makeCustomer('+998931112233', 'Zuhra');
  const daughter = await makeCustomer('+998901112233', 'Aziza');
  await expect(login.requestFamilyCode(ctxOf(daughter.id), '+998931112233')).rejects.toMatchObject({
    response: { code: 'CODE_NOT_SENT' },
  });
  expect(sent).toHaveLength(0);
  expect(tgSent).toHaveLength(0);
});

it('oila: o‘z raqami va bazada yo‘q raqam — rad', async () => {
  const me = await makeCustomer('+998901112233', 'Aziza');
  await expect(login.requestFamilyCode(ctxOf(me.id), '+998901112233')).rejects.toThrow('o‘zingizning');
  await expect(login.requestFamilyCode(ctxOf(me.id), '+998939990000')).rejects.toThrow('bizda yo‘q');
  expect(sent).toHaveLength(0);
});

it('oila: so‘rovchiga sutkada 5 urinish — topilmagan raqam ham sanaladi, 6-si rad va SMS yo‘q', async () => {
  const me = await makeCustomer('+998901112233', 'Aziza');
  const owner = await makeCustomer('+998931112233', 'Zuhra');
  for (let i = 0; i < 5; i += 1) {
    await expect(
      login.requestFamilyCode(ctxOf(me.id), `+99893999000${i}`),
    ).rejects.toThrow('bizda yo‘q');
  }
  await expect(login.requestFamilyCode(ctxOf(me.id), owner.phoneNumber)).rejects.toMatchObject({
    response: { code: 'FAMILY_DAILY' },
  });
  expect(sent).toHaveLength(0);
});

it('korxona kunlik chegarasi fonda ketayotgan (kanali hali `none`) kodlarni ham sanaydi', async () => {
  const c = await makeCustomer('+998901112233', 'Aziza');
  const rows = Array.from({ length: 50 }, () => ({
    companyId: COMPANY,
    purpose: 'login' as const,
    phone: '+998900000000',
    customerId: c.id,
    requesterId: null,
    channel: 'none' as const,
    codeHash: 'x',
    expiresAt: new Date(Date.now() + 60_000),
    attempts: 0,
    consumedAt: null,
  }));
  await ds.getRepository(CustomerAppCode).save(rows);
  await expect(login.requestLoginCode(COMPANY, '+998901112233')).rejects.toMatchObject({
    response: { code: 'CODE_BUSY' },
  });
});

describe('asosiy raqamni almashtirish — yangi raqamga SMS kod', () => {
  const sessionOf = async (customerId: string, phone: string) =>
    ds.getRepository(CustomerAppSession).save(
      ds.getRepository(CustomerAppSession).create({
        companyId: COMPANY,
        customerId,
        phone,
        expiresAt: new Date(Date.now() + 86_400_000),
        lastSeenAt: new Date(),
      }),
    );

  it('kod YANGI raqamga; tasdiqlansa raqam almashadi, eski — qo‘shimcha; boshqa qurilma chiqadi; eskisiga xabar', async () => {
    const c = await makeCustomer('+998901112233', 'Aziza');
    const here = await sessionOf(c.id, '+998901112233');
    const other = await sessionOf(c.id, '+998901112233');
    const ctx = { ...ctxOf(c.id), sessionId: here.id };

    await login.requestPhoneChange(ctx, '+998 93 555 44 33');
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('+998935554433');
    const code = codeOf(sent[0].text);

    await expect(login.verifyPhoneChange(ctx, '+998935554433', code === '0000' ? '1111' : '0000')).rejects.toThrow();
    const ok = await login.verifyPhoneChange(ctx, '+998935554433', code);
    expect(ok).toMatchObject({ ok: true, phone: '+998935554433' });
    await login.settled();

    const after = await customers().findOneByOrFail({ id: c.id });
    expect(after.phoneNumber).toBe('+998935554433');
    expect(after.phoneNumber2).toBe('+998901112233');
    // Joriy sessiya yangi raqam bilan ochiq, boshqasi yopiq.
    await expect(sessions.assertOpen(COMPANY, here.id, c.id)).resolves.toBeUndefined();
    await expect(sessions.assertOpen(COMPANY, other.id, c.id)).rejects.toThrow();
    // Telegramsiz mijozning eski raqamiga SMS ketmaydi (rahbar, 2026-12-04).
    expect(sent).toHaveLength(1);
    expect(tgSent).toHaveLength(0);
  });

  it('boshqa kartadagi raqam va hozirgi raqam — rad, SMS yo‘q', async () => {
    const c = await makeCustomer('+998901112233', 'Aziza');
    await makeCustomer('+998935554433', 'Begona');
    await expect(login.requestPhoneChange(ctxOf(c.id), '+998935554433')).rejects.toMatchObject({
      response: { code: 'PHONE_TAKEN' },
    });
    await expect(login.requestPhoneChange(ctxOf(c.id), '+998901112233')).rejects.toMatchObject({
      response: { code: 'PHONE_SAME' },
    });
    expect(sent).toHaveLength(0);
  });

  it('Telegramga ulangan mijozning eski raqamiga — botda xabar, SMS emas', async () => {
    const c = await makeCustomer('+998901112233', 'Aziza', { telegramChatId: '555' });
    await login.requestPhoneChange(ctxOf(c.id), '+998935554433');
    await login.verifyPhoneChange(ctxOf(c.id), '+998935554433', codeOf(sent[0].text));
    await login.settled();
    expect(sent).toHaveLength(1);
    expect(tgSent.at(-1)?.text).toContain('almashtirildi');
    expect(tgSent.at(-1)?.text).toContain('+998712005060');
  });
});

describe('Telegram ichida boshqa raqam bilan kirish — SMS kod', () => {
  it('kod FAQAT SMS (karta boshqa Telegram’ga ulangan bo‘lsa ham); tasdiqlansa shu Telegram kartaga o‘tadi', async () => {
    const c = await makeCustomer('+998901112233', 'Aziza', { telegramChatId: '111' });
    await login.requestLoginCode(COMPANY, '+998901112233', { smsOnly: true });
    await login.settled();
    expect(tgSent).toHaveLength(0);
    expect(sent).toHaveLength(1);
    await expect(login.linkTelegramByCode(COMPANY, '222', '+998901112233', '0000' === codeOf(sent[0].text) ? '1111' : '0000')).rejects.toThrow();
    const ok = await login.linkTelegramByCode(COMPANY, '222', '+998901112233', codeOf(sent[0].text));
    expect(ok).toMatchObject({ ok: true, isNew: false });
    expect((await customers().findOneByOrFail({ id: c.id })).telegramChatId).toBe('222');
  });

  it('bazada yo‘q raqam — ismsiz karta ochiladi va Telegram unga ulanadi', async () => {
    await login.requestLoginCode(COMPANY, '+998935554433', { smsOnly: true });
    await login.settled();
    const ok = await login.linkTelegramByCode(COMPANY, '333', '+998935554433', codeOf(sent[0].text));
    expect(ok).toMatchObject({ ok: true, isNew: true });
    const card = await customers().findOneByOrFail({ telegramChatId: '333' });
    expect(card.phoneNumber).toBe('+998935554433');
  });
});

it('shaxsiy ma’lumot roziligi: yoziladi (versiya, kanal), qaytarib olinsa tozalanadi; raqam almashsa SAQLANADI', async () => {
  const c = await makeCustomer('+998901119988', 'Dilnoza');
  const profile = new CustomerProfileService(customers(), { record: async () => undefined } as never);
  expect(await profile.setPrivacyConsent(COMPANY, c.id, { version: 1, channel: 'web' })).toBe('ok');
  let row = await customers().findOneByOrFail({ id: c.id });
  expect(row.pdConsentVersion).toBe(1);
  expect(row.pdConsentChannel).toBe('web');
  expect(row.pdConsentAt).toBeInstanceOf(Date);
  // Rozilik ODAMNIKI — raqam almashsa qoladi (aksiya roziligidan farqli).
  await profile.changePhone(COMPANY, c.id, '+998901119977', { via: 'sms' });
  row = await customers().findOneByOrFail({ id: c.id });
  expect(row.pdConsentVersion).toBe(1);
  expect(await profile.setPrivacyConsent(COMPANY, c.id, null)).toBe('ok');
  row = await customers().findOneByOrFail({ id: c.id });
  expect([row.pdConsentAt, row.pdConsentVersion, row.pdConsentChannel]).toEqual([null, null, null]);
  expect(await profile.setPrivacyConsent(OTHER, c.id, { version: 1, channel: 'web' })).toBe('not_found');
});
