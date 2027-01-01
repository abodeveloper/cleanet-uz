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
  creditAdPeople,
  mergedCampaignId,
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

describe('odamni reklama olib keldi — yagona qoida (creditAdPeople)', () => {
  let n = 100;
  const person = async (): Promise<string> => {
    n += 1;
    const [row] = await ds.query(
      `INSERT INTO customers (company_id, full_name, phone_number)
       VALUES ($1, 'Odam', $2) RETURNING id`,
      [COMPANY, `+998911000${n}`],
    );
    return row.id;
  };
  const order = async (
    customerId: string,
    hoursAgo: number,
    status = 'completed',
  ): Promise<string> => {
    n += 1;
    const [row] = await ds.query(
      `INSERT INTO orders (company_id, order_number, customer_id, total_amount, status, created_at)
       VALUES ($1, $2, $3, 1000, $4, now() - make_interval(hours => $5)) RETURNING id`,
      [COMPANY, n, customerId, status, hoursAgo],
    );
    return row.id;
  };
  const lead = (
    customerId: string,
    hoursAgo: number,
    more: { orderId?: string; status?: string; check?: boolean } = {},
  ) =>
    ds.query(
      `INSERT INTO customer_order_requests
         (company_id, customer_id, source, status, campaign_id, order_id, customer_match_check, created_at)
       VALUES ($1, $2, 'telegram', $3, $4, $5, $6, now() - make_interval(hours => $7))`,
      [
        COMPANY,
        customerId,
        more.status ?? 'pending',
        insta.id,
        more.orderId ?? null,
        more.check ?? false,
        hoursAgo,
      ],
    );
  const campaignOf = async (id: string): Promise<string | null> => {
    await creditAdPeople(ds.manager);
    const [row] = await ds.query(
      'SELECT campaign_id FROM customers WHERE id = $1',
      [id],
    );
    return row.campaign_id;
  };

  it('bazada turgan, hali buyurtma bermagan odam — reklamaniki', async () => {
    const id = await person();
    await lead(id, 2);
    await order(id, 1);
    expect(await campaignOf(id)).toBe(insta.id);
  });

  it('operator natijani buyurtmadan KEYIN yozadi — baribir reklamaniki', async () => {
    const id = await person();
    const orderId = await order(id, 2);
    await lead(id, 1, { orderId, status: 'converted' });
    expect(await campaignOf(id)).toBe(insta.id);
  });

  it('eski mijoz reklamadan qayta yozsa — reklamaniki emas', async () => {
    const id = await person();
    await order(id, 48);
    await lead(id, 1);
    expect(await campaignOf(id)).toBeNull();
  });

  it('bekor qilingan buyurtma to‘siq emas; soxta va tasdiqlanmagan odam yozilmaydi', async () => {
    const cancelled = await person();
    await order(cancelled, 48, 'cancelled');
    await lead(cancelled, 1);
    expect(await campaignOf(cancelled)).toBe(insta.id);
    const fake = await person();
    await lead(fake, 1, { status: 'fake' });
    expect(await campaignOf(fake)).toBeNull();
    const unsure = await person();
    await lead(unsure, 1, { check: true });
    expect(await campaignOf(unsure)).toBeNull();
  });

  it('kartalar birlashganda reklama birinchi buyurtma bergan kartadan', () => {
    const card = (campaignId: string | null, firstOrderAt: number | null) => ({
      campaignId,
      firstOrderAt,
    });
    expect(mergedCampaignId(card(null, null), card('b', null))).toBe('b');
    expect(mergedCampaignId(card(null, 1), card('b', null))).toBeNull();
    expect(mergedCampaignId(card(null, 5), card('b', 1))).toBe('b');
    expect(mergedCampaignId(card('a', null), card(null, 1))).toBeNull();
  });
});

describe('xatoni tuzatish', () => {
  it('raqami boshqa faol reklamaga berilgan bo‘lsa qayta yoqilmaydi', async () => {
    const phoneNumber = '+998905550001';
    const first = await service.create(
      { name: 'Birinchi', channel: 'offline', phoneNumber },
      null as never,
    );
    await service.update(first.id, { archived: true });
    const second = await service.create(
      { name: 'Ikkinchi', channel: 'telegram', phoneNumber },
      null as never,
    );
    await expect(service.update(first.id, { archived: false })).rejects.toThrow(
      /Ikkinchi/,
    );
    // Tugagani bazada birinchi tursa ham, faoli topiladi.
    await expect(
      service.create(
        { name: 'Uchinchi', channel: 'other', phoneNumber },
        null as never,
      ),
    ).rejects.toThrow(/Ikkinchi/);
    await service.update(second.id, { archived: true });
    expect(
      (await service.update(first.id, { archived: false })).archivedAt,
    ).toBeNull();
  });

  it('kelajak sanasi bilan sarf yozilmaydi', async () => {
    await expect(
      service.addSpend(
        insta.id,
        { spentOn: '2099-01-01', amount: 1000 },
        null as never,
      ),
    ).rejects.toThrow(/kelajakda/);
  });

  it('Meta reklamasi ajratiladi va to‘g‘ri reklamaga qayta bog‘lanadi', async () => {
    const right = await service.create(
      { name: 'To‘g‘risi', channel: 'instagram' },
      null as never,
    );
    const [p] = await ds.query(
      `INSERT INTO customers (company_id, full_name, phone_number)
       VALUES ($1, 'Ajrat', '+998900000077') RETURNING id`,
      [COMPANY],
    );
    await ds.query(
      `INSERT INTO customer_order_requests (company_id, customer_id, source, status, ad_id)
       VALUES ($1, $2, 'instagram', 'pending', '777')`,
      [COMPANY, p.id],
    );
    const campaignOf = async (): Promise<string | null> =>
      (
        await ds.query('SELECT campaign_id FROM customers WHERE id = $1', [
          p.id,
        ])
      )[0].campaign_id;
    await service.linkAd(insta.id, '777');
    expect(await campaignOf()).toBe(insta.id);
    await service.unlinkAd(insta.id, '777');
    expect(await campaignOf()).toBeNull();
    expect(await service.unlinkedAds()).toEqual([
      expect.objectContaining({ adId: '777', requests: 1 }),
    ]);
    await service.linkAd(right.id, '777');
    expect(await campaignOf()).toBe(right.id);
    const row = (await service.list({})).campaigns.find(
      (c) => c.id === right.id,
    );
    expect(row?.adIds).toEqual(['777']);
    await expect(service.unlinkAd(insta.id, '777')).rejects.toThrow();
  });

  it('odam shu reklamadan boshqa yo‘l bilan ham kelgan bo‘lsa — ajratilganda qoladi', async () => {
    const c = await service.create(
      { name: 'Ikki yo‘l', channel: 'instagram' },
      null as never,
    );
    const people: { id: string }[] = await ds.query(
      `INSERT INTO customers (company_id, full_name, phone_number, telegram_chat_id)
       VALUES ($1, 'Botdan', '+998900000081', '8801'), ($1, 'Qo‘ng‘iroqdan', '+998900000082', NULL)
       RETURNING id`,
      [COMPANY],
    );
    for (const p of people) {
      await ds.query(
        `INSERT INTO customer_order_requests (company_id, customer_id, source, status, ad_id)
         VALUES ($1, $2, 'instagram', 'pending', '888')`,
        [COMPANY, p.id],
      );
    }
    await service.linkAd(c.id, '888');
    await recordCampaignVisit(ds.manager, COMPANY, c.code, '8801');
    await ds.query(
      `INSERT INTO customer_order_requests (company_id, customer_id, source, status, campaign_id)
       VALUES ($1, $2, 'call', 'declined', $3)`,
      [COMPANY, people[1].id, c.id],
    );
    await service.unlinkAd(c.id, '888');
    const rows: { campaign_id: string | null }[] = await ds.query(
      'SELECT campaign_id FROM customers WHERE id = ANY($1)',
      [people.map((p) => p.id)],
    );
    expect(rows.map((r) => r.campaign_id)).toEqual([c.id, c.id]);
  });

  it('reklamasiz kelganlar summasi menejerga chiqmaydi', async () => {
    expect((await service.list({}, false)).organic.revenue).toBeNull();
    expect(typeof (await service.list({})).organic.revenue).toBe('number');
  });
});
