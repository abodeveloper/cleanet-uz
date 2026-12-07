import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { PromoSmsCampaign } from '../../entities/promo-sms-campaign.entity';
import { PromoSmsTemplate } from '../../entities/promo-sms-template.entity';
import { SmsBalanceEntry } from '../../entities/sms-balance-entry.entity';
import { SmsTopup } from '../../entities/sms-topup.entity';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
import { EskizSendRejectedError } from '../sms/eskiz-sms.service';
import { composePromoSms } from './promo-sms-rules';
import { PromoSmsSenderService } from './promo-sms-sender.service';

/**
 * SMS xabarnomani yuborish — soxta Eskiz bilan, haqiqiy baza: pul band →
 * yuborish → yakun; chastota chegarasi; Eskiz javobsiz — qayta yuborilmaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_promo_sms_send`,
};
const COMPANY = '66666666-1111-4666-8666-666666666666';
const PHONE = '+998901112233';
const CFG = {
  markupPct: 20,
  topupMin: 100000,
  serviceReserve: 300000,
  topupEnabled: true,
  partPrice: 370,
};
let ds: DataSource;
let sender: PromoSmsSenderService;
let balance: SmsBalanceService;
const eskiz = {
  getLimit: jest.fn(async () => 10_000_000),
  sendBatch: jest.fn(async () => ({ requestId: 'r1' })),
  totalByDispatch: jest.fn(async (_dispatchId?: number): Promise<unknown> => ({
    data: [{ ad_spent: 680 }],
  })),
  messagesByDispatch: jest.fn(
    async (_dispatchId?: number, _page?: number): Promise<unknown> => null,
  ),
};

async function campaign(
  text = 'Bu hafta 20% chegirma',
  audience: PromoSmsCampaign['audience'] = { kind: 'all' },
  templateId: string | null = null,
): Promise<string> {
  const full = composePromoSms({ senderName: 'EcoWash', text })!;
  const c = await ds.getRepository(PromoSmsCampaign).save(
    ds.getRepository(PromoSmsCampaign).create({
      companyId: COMPANY,
      templateId,
      text,
      full,
      audience,
      status: 'scheduled',
      sendAt: new Date(Date.now() - 60_000),
    }),
  );
  return c.id;
}

beforeAll(async () => {
  process.env.PROMO_SMS_DEV = '1';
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
  await ds.query(
    `CREATE SEQUENCE IF NOT EXISTS "promo_sms_dispatch_seq" START 1000`,
  );
  await ds
    .getRepository(Company)
    .save(
      ds
        .getRepository(Company)
        .create({ id: COMPANY, name: 'EcoWash', customerPhone: PHONE }),
    );
  const repo = ds.getRepository(Customer);
  for (let i = 0; i < 3; i++) {
    await repo.save(
      repo.create({
        companyId: COMPANY,
        fullName: `R${i}`,
        phoneNumber: `+99890111000${i}`,
        promoSmsConsentAt: new Date(),
        // Botda rozi bo'lgan odamning Telegram'i bor — xabarnoma baribir unga ham.
        ...(i === 0 ? { telegramChatId: '700000001' } : {}),
      }),
    );
  }
  await repo.save(
    repo.create({
      companyId: COMPANY,
      fullName: 'Rozisiz',
      phoneNumber: '+998901110009',
    }),
  );
  const platform = {
    getSmsBalanceConfig: async () => CFG,
    getPublicApiBaseUrl: async () => 'https://api.test',
    isClickCheckoutReady: async () => true,
  };
  balance = new SmsBalanceService(
    ds.getRepository(SmsTopup),
    ds.getRepository(SmsBalanceEntry),
    ds.getRepository(Company),
    platform as never,
    { record: async () => undefined } as never,
    { get: () => '' } as never,
  );
  // `alsoTelegram: false` — standart: xizmat SMS'i Telegram'i borlarga ketmaydi.
  // Xabarnomaga bu ta'sir qilmasligi kerak (3 rozining biri Telegram'da).
  const customerSms = {
    policy: async () => ({ off: null, alsoTelegram: false }),
    promoOff: async () => null,
    promoKeep: async () => 0,
  };
  sender = new PromoSmsSenderService(
    ds,
    eskiz as never,
    customerSms as never,
    balance,
    platform as never,
    { get: () => 'secret' } as never,
    { customerChannels: async () => ({ serve: true, newWork: true }) } as never,
  );
  await balance.manualAdjust(COMPANY, 10000, 'sinov', {
    userId: COMPANY,
  } as never);
});

afterAll(async () => {
  await ds?.destroy();
});

it('boshlash: faqat rozilarga, taxmin band, yuborish, tugash', async () => {
  const id = await campaign();
  await sender.startDue();
  // 3 rozi × 1 qism × 370 × 1,2 = 1332
  expect(await balance.balance(COMPANY)).toBe(10000 - 1332);
  await sender.sendBatches();
  expect(eskiz.sendBatch).toHaveBeenCalledTimes(1);
  const call = eskiz.sendBatch.mock.calls[0] as unknown as [
    { messages: { text: string }[]; dispatchId: number; callbackUrl: string },
  ];
  expect(call[0].messages).toHaveLength(3);
  expect(call[0].messages[0].text).toBe('EcoWash: Bu hafta 20% chegirma');
  expect(call[0].callbackUrl).toMatch(
    /^https:\/\/api\.test\/sms\/eskiz-callback\//,
  );
  await sender.sendBatches();
  expect(await sender.progress(id)).toMatchObject({ sent: 3, pending: 0 });
  const [a] = await ds.query(
    `SELECT status FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(a.status).toBe('sent');

  // Yakun: 48 soatdan keyin Eskiz 680 deydi → 816 (ustama bilan), farq qaytadi.
  await ds.query(
    `UPDATE promo_sms_campaigns SET finished_at = now() - interval '49 hours' WHERE id = $1`,
    [id],
  );
  await sender.settleDue();
  expect(await balance.balance(COMPANY)).toBe(10000 - 816);
});

it('chastota: 30 kunda 2 tadan ortiq olmaydi', async () => {
  const id2 = await campaign('Ikkinchi aksiya');
  await sender.startDue();
  await sender.sendBatches();
  const id3 = await campaign('Uchinchi aksiya');
  await sender.startDue();
  const [a] = await ds.query(
    `SELECT status, error FROM promo_sms_campaigns WHERE id = $1`,
    [id3],
  );
  expect(a).toMatchObject({ status: 'cancelled', error: 'no_recipients' });
});

it('Eskiz javob bermasa — «noma’lum», qayta yuborilmaydi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  eskiz.sendBatch.mockClear();
  eskiz.sendBatch.mockRejectedValueOnce(new Error('timeout'));
  const id = await campaign('To‘rtinchi');
  await sender.startDue();
  await sender.sendBatches();
  await sender.sendBatches();
  expect(eskiz.sendBatch).toHaveBeenCalledTimes(1);
  expect(await sender.progress(id)).toMatchObject({ pending: 0 });
  const [row] = await ds.query(
    `SELECT COUNT(*)::int AS n FROM promo_sms_deliveries WHERE campaign_id = $1 AND status = 'unknown'`,
    [id],
  );
  expect(row.n).toBe(3);
});

it('Eskiz balansi zaxiradan pastga tushsa boshlanmaydi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  eskiz.getLimit.mockResolvedValueOnce(300500);
  const id = await campaign('Beshinchi');
  await sender.startDue();
  const [a] = await ds.query(
    `SELECT status, error FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(a).toMatchObject({ status: 'cancelled', error: 'eskiz_low' });
});

it('Eskiz zaxirasi: boshqa ketayotgan tarqatmaning yuborilmagan qismlari ham hisobga olinadi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'cancelled' WHERE status IN ('scheduled','sending')`,
  );
  // Boshqa tarqatma: 1000 qism hali navbatda (1000 × 370 = 370 000).
  const other = await campaign('Boshqa ketayotgan');
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'sending', dispatch_id = 7000 WHERE id = $1`,
    [other],
  );
  await ds.query(
    `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, parts, status)
     SELECT $1, $2, id, 1000, 'pending' FROM customers WHERE company_id = $2 LIMIT 1`,
    [other, COMPANY],
  );
  // Balans 670 000: o'zi (3 × 370) sig'adi, lekin navbatdagi 370 000 bilan zaxira (300 000) buziladi.
  eskiz.getLimit.mockResolvedValueOnce(670_000);
  const id = await campaign('Zaxira tekshiruvi');
  await sender.startDue();
  const [a] = await ds.query(
    `SELECT status, error FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(a).toMatchObject({ status: 'cancelled', error: 'eskiz_low' });
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'cancelled' WHERE id = $1`,
    [other],
  );
  await ds.query(`DELETE FROM promo_sms_deliveries`);
});

it('SMS 6 soatdan ko‘p yuborib bo‘lmasa — qolganlari «muddati o‘tdi», kechikib ketmaydi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'cancelled' WHERE status IN ('scheduled','sending')`,
  );
  // Oldingi testlarning yakunlanmagan jo'natmalari — qatorlari o'chdi, endi
  // darrov yakunlanadi (oxirgi hisobot = yakun) va bu testning summasini buzardi.
  await ds.query(
    `UPDATE promo_sms_campaigns SET settled_at = now() WHERE settled_at IS NULL`,
  );
  const before = await balance.balance(COMPANY);
  const id = await campaign('SMS o‘chiq qoldi');
  await sender.startDue();
  // Platformada SMS o'chiq: hech narsa ketmaydi, qatorlar navbatda qoladi.
  eskiz.sendBatch.mockResolvedValueOnce(null as never);
  await sender.sendBatches();
  expect(await sender.progress(id)).toMatchObject({ pending: 3, expired: 0 });
  // 7 soat o'tdi, hali ham o'chiq.
  await ds.query(
    `UPDATE promo_sms_campaigns SET started_at = now() - interval '7 hours' WHERE id = $1`,
    [id],
  );
  eskiz.sendBatch.mockResolvedValueOnce(null as never);
  await sender.sendBatches();
  expect(await sender.progress(id)).toMatchObject({
    pending: 0,
    expired: 3,
    sent: 0,
  });
  await sender.sendBatches();
  const [a] = await ds.query(
    `SELECT status FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(a.status).toBe('sent');
  await ds.query(
    `UPDATE promo_sms_campaigns SET finished_at = now() - interval '49 hours' WHERE id = $1`,
    [id],
  );
  await sender.settleDue();
  expect(await balance.balance(COMPANY)).toBe(before);
});

it('callback: maxfiy kalitsiz rad, kalit bilan holat yoziladi', async () => {
  expect(await sender.applyCallback('wrong', {})).toBe(false);
  const [d] = await ds.query(`SELECT id FROM promo_sms_deliveries LIMIT 1`);
  const id = await campaign('Oltinchi');
  void id;
  if (d) {
    await sender.applyCallback(sender.callbackToken(), {
      user_sms_id: d.id,
      status: 'DELIVRD',
    });
  }
  expect(
    await sender.applyCallback(sender.callbackToken(), {
      user_sms_id: 'x',
      status: 'DELIVRD',
    }),
  ).toBe(true);
});

it('Eskiz’ga user_sms_id — qisqa raqam (≤ 12 belgi), callback shu bilan topadi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'cancelled' WHERE status IN ('scheduled','sending')`,
  );
  eskiz.sendBatch.mockClear();
  const id = await campaign('Qisqa raqam');
  await sender.startDue();
  await sender.sendBatches();
  const call = eskiz.sendBatch.mock.calls[0] as unknown as [
    { messages: { userSmsId: string }[] },
  ];
  const ids = call[0].messages.map((m) => m.userSmsId);
  expect(ids.length).toBe(3);
  for (const u of ids) expect(u).toMatch(/^\d{1,12}$/);
  await sender.applyCallback(sender.callbackToken(), {
    user_sms_id: ids[0],
    status: 'DELIVRD',
  });
  expect(await sender.progress(id)).toMatchObject({ delivered: 1 });
});

it('holat callback’siz: Eskiz ro‘yxatidan (sahifalab); «noma’lum» — ketgan bo‘lsa «ketdi»', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'cancelled' WHERE status IN ('scheduled','sending')`,
  );
  eskiz.sendBatch.mockClear();
  eskiz.sendBatch.mockRejectedValueOnce(new Error('timeout'));
  const id = await campaign('Callbacksiz');
  await sender.startDue();
  await sender.sendBatches();
  expect(await sender.progress(id)).toMatchObject({ unknown: 3 });
  const refs = (
    (await ds.query(
      `SELECT ref FROM promo_sms_deliveries WHERE campaign_id = $1 ORDER BY ref`,
      [id],
    )) as { ref: string }[]
  ).map((r) => String(r.ref));
  const [{ dispatch_id: dispatchId }] = (await ds.query(
    `SELECT dispatch_id FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  )) as { dispatch_id: number }[];
  eskiz.messagesByDispatch.mockImplementation(
    async (d?: number, page?: number) => {
      if (d !== dispatchId) return null;
      return page === 1
        ? {
            data: {
              current_page: 1,
              last_page: 2,
              result: [
                { user_sms_id: refs[0], status: 'DELIVERED' },
                { user_sms_id: refs[1], status: 'UNDELIVERED' },
              ],
            },
          }
        : {
            data: {
              current_page: 2,
              last_page: 2,
              result: [{ user_sms_id: refs[2], status: 'TRANSMTD' }],
            },
          };
    },
  );
  await sender.pollStatuses();
  expect(await sender.progress(id)).toMatchObject({
    delivered: 1,
    failed: 1,
    unknown: 0,
    sent: 3,
  });
  const [last] = (await ds.query(
    `SELECT status FROM promo_sms_deliveries WHERE ref = $1`,
    [refs[2]],
  )) as { status: string }[];
  expect(last.status).toBe('submitted');
  eskiz.messagesByDispatch.mockReset();
  eskiz.messagesByDispatch.mockResolvedValue(null);
});

it('kimga: oxirgi buyurtmasidan 60 kun o‘tganlar — faqat shular', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  const [old, fresh] = (await ds.query(
    `SELECT id FROM customers WHERE company_id = $1 AND promo_sms_consent_at IS NOT NULL ORDER BY phone_number LIMIT 2`,
    [COMPANY],
  )) as { id: string }[];
  let n = 1;
  for (const [cust, days] of [
    [old.id, 90],
    [fresh.id, 5],
  ] as const) {
    await ds.query(
      `INSERT INTO orders (company_id, customer_id, order_number, status, created_at)
       VALUES ($1, $2, $4, 'completed', now() - ($3 || ' days')::interval)`,
      [COMPANY, cust, String(days), n++],
    );
  }
  expect(
    await sender.countRecipients(COMPANY, { kind: 'inactive', days: 60 }),
  ).toBe(1);
  expect(await sender.countRecipients(COMPANY, { kind: 'customers' })).toBe(2);
  expect(await sender.countRecipients(COMPANY, { kind: 'prospects' })).toBe(1);

  // «Kimlar?» ro'yxati son bilan AYNAN bir shart — farq qilmasin.
  const inactive = await sender.listRecipients(
    COMPANY,
    { kind: 'inactive', days: 60 },
    500,
  );
  expect(inactive.map((p) => p.id)).toEqual([old.id]);
  for (const kind of ['all', 'customers', 'prospects'] as const) {
    expect((await sender.listRecipients(COMPANY, { kind }, 500)).length).toBe(
      await sender.countRecipients(COMPANY, { kind }),
    );
  }
  expect(await sender.listRecipients(COMPANY, { kind: 'all' }, 1)).toHaveLength(
    1,
  );
});

it('tayyorlashda xato (pul band qilinmagan) — rejaga qaytadi, qotib qolmaydi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  // Oldingi testlardan rejada qolganlari bitta martalik Eskiz xatosini «yemasin».
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'cancelled' WHERE status = 'scheduled'`,
  );
  eskiz.getLimit.mockRejectedValueOnce(new Error('network'));
  const id = await campaign('Yettinchi');
  await sender.startDue();
  const [a] = await ds.query(
    `SELECT status, started_at FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(a).toMatchObject({ status: 'scheduled', started_at: null });
  await sender.startDue();
  const [b] = await ds.query(
    `SELECT status, dispatch_id FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(b.status).toBe('sending');
  expect(b.dispatch_id).not.toBeNull();
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'cancelled' WHERE id = $1`,
    [id],
  );
});

it('tayyorlash o‘rtasida to‘xtagan (pul band) — pul qaytadi, «send_failed»', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  const id = await campaign('Sakkizinchi');
  const before = await balance.balance(COMPANY);
  // Jarayon reserve'dan keyin, surat olinmasdan o'chdi.
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'sending', started_at = now() - interval '11 minutes' WHERE id = $1`,
    [id],
  );
  await balance.reserve(COMPANY, id, 500);
  expect(await balance.balance(COMPANY)).toBe(before - 500);
  await sender.recoverStuck();
  const [a] = await ds.query(
    `SELECT status, error FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(a).toMatchObject({ status: 'cancelled', error: 'send_failed' });
  expect(await balance.balance(COMPANY)).toBe(before);
});

it('matn rejadan keyin tasdig‘ini yo‘qotsa — boshlanmaydi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  const text = 'To‘qqizinchi';
  const t = await ds.getRepository(PromoSmsTemplate).save(
    ds.getRepository(PromoSmsTemplate).create({
      companyId: COMPANY,
      text,
      full: composePromoSms({ senderName: 'EcoWash', text }),
      moderation: null,
      moderationRaw: 'missing',
    }),
  );
  const id = await campaign(text, { kind: 'all' }, t.id);
  await sender.startDue();
  const [a] = await ds.query(
    `SELECT status, error FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(a).toMatchObject({ status: 'cancelled', error: 'not_approved' });
});

it('Eskiz partiyani aniq rad etsa — «rad etildi», yuborilganga kirmaydi, pul qaytadi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  eskiz.sendBatch.mockClear();
  eskiz.sendBatch.mockRejectedValueOnce(
    new EskizSendRejectedError('template not approved', 400, false),
  );
  // Oldingi testlarning yakunlanmagan jo'natmalari — qatorlari o'chdi, endi
  // darrov yakunlanadi (oxirgi hisobot = yakun) va bu testning summasini buzardi.
  await ds.query(
    `UPDATE promo_sms_campaigns SET settled_at = now() WHERE settled_at IS NULL`,
  );
  const before = await balance.balance(COMPANY);
  const id = await campaign('O‘ninchi');
  await sender.startDue();
  await sender.sendBatches();
  await sender.sendBatches();
  expect(eskiz.sendBatch).toHaveBeenCalledTimes(1);
  expect(await sender.progress(id)).toMatchObject({
    sent: 0,
    rejected: 3,
    pending: 0,
  });
  const [a] = await ds.query(
    `SELECT status FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(a.status).toBe('sent');
  await ds.query(
    `UPDATE promo_sms_campaigns SET finished_at = now() - interval '49 hours' WHERE id = $1`,
    [id],
  );
  await sender.settleDue();
  expect(await balance.balance(COMPANY)).toBe(before);
});

it('yakun: Eskiz javobi tanilmaganlar yangilarini to‘smaydi', async () => {
  const ids: string[] = [];
  for (let i = 0; i < 10; i++) {
    const id = await campaign(`Tanilmagan ${i}`);
    ids.push(id);
    await ds.query(
      `UPDATE promo_sms_campaigns SET status = 'sent', reserved = 100, dispatch_id = ${5000 + i},
         settle_raw = '{"x":1}', finished_at = now() - interval '60 hours' WHERE id = $1`,
      [id],
    );
    await ds.query(
      `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, status)
       SELECT $1, $2, id, 'delivered' FROM customers WHERE company_id = $2 LIMIT 1`,
      [id, COMPANY],
    );
  }
  const fresh = await campaign('Yangi yakun');
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'sent', reserved = 100, dispatch_id = 6000,
       finished_at = now() - interval '49 hours' WHERE id = $1`,
    [fresh],
  );
  await ds.query(
    `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, status)
     SELECT $1, $2, id, 'delivered' FROM customers WHERE company_id = $2 LIMIT 1`,
    [fresh, COMPANY],
  );
  await balance.reserve(COMPANY, fresh, 100);
  eskiz.totalByDispatch.mockImplementation(async (d?: number) =>
    d === 6000 ? { data: [{ ad_spent: 50 }] } : { odd: true },
  );
  await sender.settleDue();
  const [a] = await ds.query(
    `SELECT settled_at FROM promo_sms_campaigns WHERE id = $1`,
    [fresh],
  );
  expect(a.settled_at).not.toBeNull();
  await ds.query(
    `UPDATE promo_sms_campaigns SET settled_at = now() WHERE id = ANY($1)`,
    [ids],
  );
});

it('yakun: hamma hisobot kelgan bo‘lsa 48 soat kutilmaydi', async () => {
  const mk = async (
    name: string,
    minutes: number,
    status: string,
    dispatch: number,
  ) => {
    const id = await campaign(name);
    await ds.query(
      `UPDATE promo_sms_campaigns SET status = 'sent', reserved = 100, dispatch_id = ${dispatch},
         finished_at = now() - interval '${minutes} minutes' WHERE id = $1`,
      [id],
    );
    await ds.query(
      `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, status)
       SELECT $1, $2, id, $3 FROM customers WHERE company_id = $2 LIMIT 1`,
      [id, COMPANY, status],
    );
    await balance.reserve(COMPANY, id, 100);
    return id;
  };
  // Hisobotlar to'liq — endigina tugagan bo'lsa ham shu zahoti yakunlanadi.
  const done = await mk('Erta yakun', 1, 'delivered', 7001);
  // Bitta hisobot hali kelmagan — kutadi.
  const waiting = await mk('Hisobot kutilmoqda', 40, 'submitted', 7002);
  eskiz.totalByDispatch.mockImplementation(async () => ({
    data: [{ ad_spent: 50 }],
  }));
  await sender.settleDue();
  const rows = (await ds.query(
    `SELECT id, settled_at FROM promo_sms_campaigns WHERE id = ANY($1)`,
    [[done, waiting]],
  )) as { id: string; settled_at: Date | null }[];
  const settled = new Map(rows.map((r) => [r.id, r.settled_at != null]));
  expect(settled.get(done)).toBe(true);
  expect(settled.get(waiting)).toBe(false);
  // Oxirgi hisobot keldi — keyingi chaqiruvda yakunlanadi.
  await ds.query(
    `UPDATE promo_sms_deliveries SET status = 'failed' WHERE campaign_id = $1`,
    [waiting],
  );
  await sender.settleDue();
  const [w] = await ds.query(
    `SELECT settled_at FROM promo_sms_campaigns WHERE id = $1`,
    [waiting],
  );
  expect(w.settled_at).not.toBeNull();
});

it('yakun: har SMS narxidan — jamlanma (total-by-dispatch) kutilmaydi', async () => {
  await ds.query(
    `UPDATE promo_sms_campaigns SET settled_at = now() WHERE settled_at IS NULL`,
  );
  const id = await campaign('Har SMS narxi');
  await ds.query(
    `UPDATE promo_sms_campaigns SET status = 'sent', reserved = 1000, dispatch_id = 8001,
       finished_at = now() WHERE id = $1`,
    [id],
  );
  await ds.query(
    `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, status, ref)
     SELECT $1, $2, id, 'delivered', 900000 + row_number() over ()
       FROM customers WHERE company_id = $2 LIMIT 2`,
    [id, COMPANY],
  );
  await balance.reserve(COMPANY, id, 1000);
  const before = await balance.balance(COMPANY);
  // Jamlanma hali bo'sh — Eskiz uni kechikib yangilaydi.
  eskiz.totalByDispatch.mockImplementation(async () => ({ data: [] }));
  // Bitta SMS narxi hali yo'q (0) — qisman summa olinmaydi.
  const rowsOf2 = (second: number) => ({
    data: {
      current_page: 1,
      last_page: 1,
      result: [
        {
          user_sms_id: '900001',
          status: 'DELIVERED',
          price: 160,
          parts_count: 1,
        },
        {
          user_sms_id: '900002',
          status: 'DELIVERED',
          price: second,
          parts_count: 1,
        },
      ],
    },
  });
  eskiz.messagesByDispatch.mockImplementation(async () => rowsOf2(0));
  await sender.settleDue();
  const [a] = await ds.query(
    `SELECT settled_at FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(a.settled_at).toBeNull();
  eskiz.messagesByDispatch.mockImplementation(async () => rowsOf2(170));
  await sender.settleDue();
  const [b] = await ds.query(
    `SELECT settled_at, cost, eskiz_cost FROM promo_sms_campaigns WHERE id = $1`,
    [id],
  );
  expect(b.settled_at).not.toBeNull();
  // 330 × ustama 1,2 = 396; 1000 − 396 qaytadi.
  expect(b.cost).toBe(396);
  // Eskiz tannarxi ham yoziladi — daromad 396 − 330.
  expect(b.eskiz_cost).toBe(330);
  expect(await balance.balance(COMPANY)).toBe(before + 1000 - 396);
  eskiz.messagesByDispatch.mockReset();
  eskiz.messagesByDispatch.mockResolvedValue(null);
});
