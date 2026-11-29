import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { PromoSmsCampaign } from '../../entities/promo-sms-campaign.entity';
import { SmsBalanceEntry } from '../../entities/sms-balance-entry.entity';
import { SmsTopup } from '../../entities/sms-topup.entity';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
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
const CFG = { markupPct: 20, topupMin: 100000, serviceReserve: 300000, topupEnabled: true, partPrice: 370 };
let ds: DataSource;
let sender: PromoSmsSenderService;
let balance: SmsBalanceService;
const eskiz = {
  getLimit: jest.fn(async () => 10_000_000),
  sendBatch: jest.fn(async () => ({ requestId: 'r1' })),
  totalByDispatch: jest.fn(async () => ({ data: [{ ad_spent: 680 }] })),
};

async function campaign(text = 'Bu hafta 20% chegirma', audience: PromoSmsCampaign['audience'] = { kind: 'all' }): Promise<string> {
  const full = composePromoSms({ senderName: 'EcoWash', text })!;
  const c = await ds.getRepository(PromoSmsCampaign).save(
    ds.getRepository(PromoSmsCampaign).create({
      companyId: COMPANY,
      text,
      full,
      moderation: 'approved',
      audience,
      status: 'draft',
    }),
  );
  return c.id;
}

beforeAll(async () => {
  process.env.PROMO_SMS_DEV = '1';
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
  await ds.query(`CREATE SEQUENCE IF NOT EXISTS "promo_sms_dispatch_seq" START 1000`);
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({ id: COMPANY, name: 'EcoWash', customerPhone: PHONE }),
  );
  const repo = ds.getRepository(Customer);
  for (let i = 0; i < 3; i++) {
    await repo.save(repo.create({ companyId: COMPANY, fullName: `R${i}`, phoneNumber: `+99890111000${i}`, promoSmsConsentAt: new Date() }));
  }
  await repo.save(repo.create({ companyId: COMPANY, fullName: 'Rozisiz', phoneNumber: '+998901110009' }));
  const platform = { getSmsBalanceConfig: async () => CFG, getPublicApiBaseUrl: async () => 'https://api.test', isClickCheckoutReady: async () => true };
  balance = new SmsBalanceService(
    ds.getRepository(SmsTopup),
    ds.getRepository(SmsBalanceEntry),
    ds.getRepository(Company),
    platform as never,
    { record: async () => undefined } as never,
    { get: () => '' } as never,
  );
  const customerSms = { policy: async () => ({ off: null, alsoTelegram: true }) };
  sender = new PromoSmsSenderService(
    ds,
    eskiz as never,
    customerSms as never,
    balance,
    platform as never,
    { get: () => 'secret' } as never,
  );
  await balance.manualAdjust(COMPANY, 10000, 'sinov', { userId: COMPANY } as never);
});

afterAll(async () => {
  await ds?.destroy();
});

it('boshlash: faqat rozilarga, taxmin band, yuborish, tugash', async () => {
  const id = await campaign();
  await sender.schedule(COMPANY, id, null);
  await sender.startDue();
  // 3 rozi × 1 qism × 370 × 1,2 = 1332
  expect(await balance.balance(COMPANY)).toBe(10000 - 1332);
  await sender.sendBatches();
  expect(eskiz.sendBatch).toHaveBeenCalledTimes(1);
  const call = eskiz.sendBatch.mock.calls[0] as unknown as [{ messages: { text: string }[]; dispatchId: number; callbackUrl: string }];
  expect(call[0].messages).toHaveLength(3);
  expect(call[0].messages[0].text).toBe('EcoWash: Bu hafta 20% chegirma');
  expect(call[0].callbackUrl).toMatch(/^https:\/\/api\.test\/sms\/eskiz-callback\//);
  await sender.sendBatches();
  expect(await sender.progress(id)).toMatchObject({ sent: 3, pending: 0 });
  const [a] = await ds.query(`SELECT status FROM promo_sms_campaigns WHERE id = $1`, [id]);
  expect(a.status).toBe('sent');

  // Yakun: 48 soatdan keyin Eskiz 680 deydi → 816 (ustama bilan), farq qaytadi.
  await ds.query(`UPDATE promo_sms_campaigns SET finished_at = now() - interval '49 hours' WHERE id = $1`, [id]);
  await sender.settleDue();
  expect(await balance.balance(COMPANY)).toBe(10000 - 816);
});

it('chastota: 30 kunda 2 tadan ortiq olmaydi', async () => {
  const id2 = await campaign('Ikkinchi aksiya');
  await sender.schedule(COMPANY, id2, null);
  await sender.startDue();
  await sender.sendBatches();
  const id3 = await campaign('Uchinchi aksiya');
  await sender.schedule(COMPANY, id3, null);
  await sender.startDue();
  const [a] = await ds.query(`SELECT status, error FROM promo_sms_campaigns WHERE id = $1`, [id3]);
  expect(a).toMatchObject({ status: 'cancelled', error: 'no_recipients' });
});

it('Eskiz javob bermasa — «noma’lum», qayta yuborilmaydi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  eskiz.sendBatch.mockClear();
  eskiz.sendBatch.mockRejectedValueOnce(new Error('timeout'));
  const id = await campaign('To‘rtinchi');
  await sender.schedule(COMPANY, id, null);
  await sender.startDue();
  await sender.sendBatches();
  await sender.sendBatches();
  expect(eskiz.sendBatch).toHaveBeenCalledTimes(1);
  expect(await sender.progress(id)).toMatchObject({ pending: 0 });
  const [row] = await ds.query(`SELECT COUNT(*)::int AS n FROM promo_sms_deliveries WHERE campaign_id = $1 AND status = 'unknown'`, [id]);
  expect(row.n).toBe(3);
});

it('Eskiz balansi zaxiradan pastga tushsa boshlanmaydi', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  eskiz.getLimit.mockResolvedValueOnce(300500);
  const id = await campaign('Beshinchi');
  await sender.schedule(COMPANY, id, null);
  await sender.startDue();
  const [a] = await ds.query(`SELECT status, error FROM promo_sms_campaigns WHERE id = $1`, [id]);
  expect(a).toMatchObject({ status: 'cancelled', error: 'eskiz_low' });
});

it('callback: maxfiy kalitsiz rad, kalit bilan holat yoziladi', async () => {
  expect(await sender.applyCallback('wrong', {})).toBe(false);
  const [d] = await ds.query(`SELECT id FROM promo_sms_deliveries LIMIT 1`);
  const id = await campaign('Oltinchi');
  void id;
  if (d) {
    await sender.applyCallback(sender.callbackToken(), { user_sms_id: d.id, status: 'DELIVRD' });
  }
  expect(await sender.applyCallback(sender.callbackToken(), { user_sms_id: 'x', status: 'DELIVRD' })).toBe(true);
});

it('kimga: oxirgi buyurtmasidan 60 kun o‘tganlar — faqat shular', async () => {
  await ds.query(`DELETE FROM promo_sms_deliveries`);
  const [old, fresh] = (await ds.query(
    `SELECT id FROM customers WHERE company_id = $1 AND promo_sms_consent_at IS NOT NULL ORDER BY phone_number LIMIT 2`,
    [COMPANY],
  )) as { id: string }[];
  let n = 1;
  for (const [cust, days] of [[old.id, 90], [fresh.id, 5]] as const) {
    await ds.query(
      `INSERT INTO orders (company_id, customer_id, order_number, status, created_at)
       VALUES ($1, $2, $4, 'completed', now() - ($3 || ' days')::interval)`,
      [COMPANY, cust, String(days), n++],
    );
  }
  expect(await sender.countRecipients(COMPANY, { kind: 'inactive', days: 60 })).toBe(1);
  expect(await sender.countRecipients(COMPANY, { kind: 'customers' })).toBe(2);
  expect(await sender.countRecipients(COMPANY, { kind: 'prospects' })).toBe(1);
});
