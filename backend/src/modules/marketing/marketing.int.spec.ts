import { join } from 'path';
import { DataSource } from 'typeorm';
import {
  CallDirection,
  CallStatus,
  TelephonyProviderKind,
} from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { MarketingCampaign } from '../../entities/marketing-campaign.entity';
import { MarketingSpend } from '../../entities/marketing-spend.entity';
import { TelephonyCall } from '../../entities/telephony-call.entity';
import {
  campaignCodeFromStart,
  campaignForCalledNumber,
  campaignForChat,
  campaignForRecentCall,
  recordCampaignVisit,
} from './marketing-attribution';
import { MarketingService } from './marketing.service';

/** Reklama kuzatuvi — bot havolasi, reklama raqami va natija hisobi. */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_marketing`,
};
const COMPANY = '77777777-7777-7777-7777-777777777777';
let ds: DataSource;
let service: MarketingService;
let insta: MarketingCampaign;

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
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({
      id: COMPANY,
      name: 'Sinov',
      telegramBotUsername: 'sinov_bot',
    }),
  );
  service = new MarketingService(
    ds.getRepository(MarketingCampaign),
    ds.getRepository(MarketingSpend),
    ds.getRepository(Company),
    { requireCompanyId: () => COMPANY } as never,
  );
  insta = await service.create(
    {
      name: 'Instagram noyabr',
      channel: 'instagram',
      phoneNumber: '90 555 44 33',
    },
    null as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

describe('reklama kuzatuvi', () => {
  it('/start belgisi faqat c_ bilan o‘qiladi', () => {
    expect(campaignCodeFromStart('/start c_abc123')).toBe('abc123');
    expect(campaignCodeFromStart('/start')).toBeNull();
    expect(campaignCodeFromStart('/start ref_1')).toBeNull();
  });

  it('havola bosildi → chat shu reklamaga bog‘lanadi, kirish bir marta sanaladi', async () => {
    const m = ds.manager;
    expect((await recordCampaignVisit(m, COMPANY, insta.code, '111'))?.id).toBe(
      insta.id,
    );
    await recordCampaignVisit(m, COMPANY, insta.code, '111');
    expect(await m.query('SELECT 1 FROM marketing_visits')).toHaveLength(1);
    expect((await campaignForChat(m, COMPANY, '111'))?.id).toBe(insta.id);
    expect(await campaignForChat(m, COMPANY, '999')).toBeNull();
    expect(await recordCampaignVisit(m, COMPANY, 'yoq', '111')).toBeNull();
  });

  it('reklama raqami — terilgan raqam va yaqindagi qo‘ng‘iroq bo‘yicha', async () => {
    const m = ds.manager;
    expect(insta.phoneNumber).toBe('+998905554433');
    expect(
      (await campaignForCalledNumber(m, COMPANY, '998905554433'))?.id,
    ).toBe(insta.id);
    await ds.getRepository(TelephonyCall).save(
      ds.getRepository(TelephonyCall).create({
        companyId: COMPANY,
        provider: TelephonyProviderKind.ZADARMA,
        externalId: 'm-1',
        direction: CallDirection.INCOMING,
        status: CallStatus.ANSWERED,
        callerNumber: '998901112233',
        calleeNumber: '998905554433',
        startedAt: new Date(Date.now() - 10 * 60_000),
        endedAt: new Date(Date.now() - 8 * 60_000),
        durationSec: 120,
      }),
    );
    expect(
      (await campaignForRecentCall(m, COMPANY, ['+998 90 111 22 33']))?.id,
    ).toBe(insta.id);
  });

  it('natija: murojaat, buyurtma, sarf va bitta buyurtma narxi', async () => {
    const [person] = await ds.query(
      `INSERT INTO customers (company_id, full_name, phone_number, campaign_id) VALUES ($1, 'A', '+998900000001', $2) RETURNING id`,
      [COMPANY, insta.id],
    );
    const [order] = await ds.query(
      `INSERT INTO orders (company_id, order_number, customer_id, total_amount, status)
       VALUES ($1, 1, $2, 200000, 'completed') RETURNING id`,
      [COMPANY, person.id],
    );
    await ds.query(
      `INSERT INTO customer_order_requests (company_id, customer_id, source, status, campaign_id, order_id)
       VALUES ($1, $2, 'telegram', 'converted', $3, $4),
              ($1, $2, 'telegram', 'declined', $3, NULL),
              ($1, $2, 'call', 'declined', NULL, NULL)`,
      [COMPANY, person.id, insta.id, order.id],
    );
    const today = new Date(Date.now() + 5 * 3600_000)
      .toISOString()
      .slice(0, 10);
    await service.addSpend(
      insta.id,
      { spentOn: today, amount: 100000 },
      null as never,
    );
    const res = await service.list({});
    const row = res.campaigns.find((c) => c.id === insta.id)!;
    expect(row).toMatchObject({
      visits: 1,
      requests: 2,
      converted: 1,
      revenue: 200000,
      spend: 100000,
      costPerOrder: 100000,
      link: `https://t.me/sinov_bot?start=c_${insta.code}`,
    });
    expect(res.organic.requests).toBe(1);
  });

  it('buyurtma ODAM bo‘yicha: murojaatsiz ochilgan buyurtma ham reklamaga', async () => {
    const [person] = await ds.query(
      `INSERT INTO customers (company_id, full_name, phone_number, campaign_id) VALUES ($1, 'B', '+998900000002', $2) RETURNING id`,
      [COMPANY, insta.id],
    );
    // Murojaat yo'q — operator to'g'ridan-to'g'ri buyurtma ochgan.
    await ds.query(
      `INSERT INTO orders (company_id, order_number, customer_id, total_amount, status)
       VALUES ($1, 2, $2, 150000, 'completed'), ($1, 3, $2, 50000, 'completed')`,
      [COMPANY, person.id],
    );
    const res = await service.list({});
    const row = res.campaigns.find((c) => c.id === insta.id)!;
    // Oldingi testdagi «A» (200 000) ham shu reklamaniki — endi ikki odam.
    expect(row.converted).toBe(2);
    expect(row.revenue).toBe(400000);
  });

  it('bir raqam ikki faol reklamada bo‘lmaydi', async () => {
    await expect(
      service.create(
        { name: 'Boshqa', channel: 'telegram', phoneNumber: '+998905554433' },
        null as never,
      ),
    ).rejects.toThrow(/reklamasida/);
  });
});
