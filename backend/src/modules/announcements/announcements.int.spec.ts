import { join } from 'path';
import { DataSource } from 'typeorm';
import type { TenantService } from '../../common/services/tenant.service';
import { Announcement } from '../../entities/announcement.entity';
import { AnnouncementDelivery } from '../../entities/announcement-delivery.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Promotion } from '../../entities/promotion.entity';
import { Service } from '../../entities/service.entity';
import { CustomerAppAnnouncementsService } from '../customer-app/customer-app-announcements.service';
import type { TelegramApiService } from '../telegram-bot/telegram-api.service';
import { AnnouncementBroadcastService } from './announcement-broadcast.service';
import { botCaption } from './announcement-rules';
import { AnnouncementsService } from './announcements.service';

const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_announcements`,
};
const COMPANY = '99999999-1111-4999-8999-999999999999';
const HOUR = 3_600_000;
let ds: DataSource;
let admin: AnnouncementsService;
let cabinet: CustomerAppAnnouncementsService;
let answers: ('sent' | 'blocked' | 'slow' | 'retry' | 'failed')[] = [];
const sentTo: string[] = [];
let queue: AnnouncementBroadcastService;

beforeAll(async () => {
  const root = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await root.initialize();
  const exists = await root.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB.database]);
  if (exists.length === 0) await root.query(`CREATE DATABASE "${DB.database}"`);
  await root.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov', telegramBotToken: 'soxta' }));
  const tenant = { requireCompanyId: () => COMPANY } as unknown as TenantService;
  const repo = ds.getRepository(Announcement);
  admin = new AnnouncementsService(tenant, ds, repo, ds.getRepository(Service));
  cabinet = new CustomerAppAnnouncementsService(ds, repo);
  const api = {
    sendAnnouncement: (chat: string) => {
      const r = answers.shift() ?? 'sent';
      if (r === 'sent') sentTo.push(chat);
      return Promise.resolve(r);
    },
  } as unknown as TelegramApiService;
  queue = new AnnouncementBroadcastService(ds, api, {
    has: () => Promise.resolve(true),
  } as never);
  for (let i = 0; i < 4; i += 1) {
    await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: `Mijoz ${i}`,
        phoneNumber: `+99890000000${i}`,
        telegramChatId: `chat-${i}`,
      }),
    );
  }
});
afterAll(async () => {
  await ds?.destroy();
});
beforeEach(async () => {
  answers = [];
  sentTo.length = 0;
  await ds.query('DELETE FROM announcement_deliveries');
  await ds.query('DELETE FROM announcements');
  await ds.query('DELETE FROM promotions');
});

const guest = { kind: 'guest', companyId: COMPANY } as never;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const repo = () => ds.getRepository(Announcement);
async function sending(over: Partial<Announcement> = {}) {
  const a = await repo().save(
    repo().create({
      companyId: COMPANY,
      title: 'Aksiya',
      body: '',
      status: 'published',
      startsAt: new Date(Date.now() - HOUR),
      botStatus: 'scheduled',
      botSendAt: new Date(Date.now() - 1000),
      ...over,
    }),
  );
  await queue.startDue();
  return a;
}
const deliveries = (id: string) =>
  ds.getRepository(AnnouncementDelivery).find({ where: { announcementId: id } });

describe('ASOSIY YO‘L', () => {
  it('yozish → mehmon va mijoz ko‘radi → murojaat → natija; tugatilsa olinadi', async () => {
    const [who, buyer] = await ds.getRepository(Customer).find({ order: { fullName: 'ASC' } });
    await ds.query(`INSERT INTO orders (company_id, order_number, customer_id, status) VALUES ($1, 1, $2, 'pending')`, [COMPANY, buyer.id]);
    const all = await admin.create({ title: 'Hammaga', status: 'published' }, null);
    const old = await admin.create({ title: 'Eskilarga', status: 'published', audience: 'customers' }, null);
    const fresh = await admin.create({ title: 'Yangilarga', status: 'published', audience: 'prospects' }, null);
    await admin.create({ title: 'Qoralama', status: 'draft' }, null);
    await admin.create({ title: 'Ertaga', status: 'published', startsAt: iso(24 * HOUR) }, null);
    const v = (id: string) => ({ kind: 'customer', ctx: { companyId: COMPANY, customerId: id } }) as never;
    const titles = async (x: never) => (await cabinet.list(x, 'uz')).map((a) => a.title).sort();
    expect(await titles(guest)).toEqual(['Hammaga', 'Yangilarga']);
    expect(await titles(v(who.id))).toEqual(['Hammaga', 'Yangilarga']);
    expect(await titles(v(buyer.id))).toEqual(['Eskilarga', 'Hammaga']);
    await cabinet.seen(guest, all.id, false);
    await cabinet.seen(v(who.id), all.id, false);
    await cabinet.seen(v(who.id), all.id, false);
    await cabinet.seen(v(buyer.id), all.id, false);
    const [r] = await ds.query(
      `INSERT INTO customer_order_requests (company_id, customer_id, status, source) VALUES ($1, $2, 'new', 'customer_app') RETURNING id`,
      [COMPANY, who.id],
    );
    await cabinet.attachRequest({ companyId: COMPANY, customerId: who.id } as never, all.id, r.id);
    expect((await admin.get(all.id)).stats).toMatchObject({ views: 2, clicks: 1, requests: 1, orders: 0 });
    await ds.query(`UPDATE customer_order_requests SET status = 'converted' WHERE id = $1`, [r.id]);
    expect((await admin.get(all.id)).stats).toMatchObject({ requests: 1, orders: 1 });
    await admin.end(all.id);
    expect(await titles(guest)).toEqual(['Yangilarga']);
    await admin.remove(old.id);
    await admin.remove(fresh.id);
    expect(await titles(guest)).toEqual([]);
  });
  it('bot: hammaga yetadi, bloklagan ajraladi, tugagach «yuborildi»', async () => {
    const a = await sending();
    answers = ['sent', 'blocked'];
    await queue.sendBatches();
    await queue.sendBatches();
    expect((await admin.get(a.id)).bot).toMatchObject({ status: 'sent', total: 4, sent: 3, blocked: 1, pending: 0 });
  });
});

describe('e’lonlar bazada', () => {
  it('muddati tugagan e’lon botga yuborilmaydi (kechasi to‘xtab, ertalab davom etganda ham)', async () => {
    const a = await sending();
    await repo().update(a.id, { endsAt: new Date(Date.now() - 1000) });
    await queue.sendBatches();
    expect(sentTo).toEqual([]);
    expect((await repo().findOneByOrFail({ id: a.id })).botStatus).toBe('cancelled');
  });

  it('vaqti kelmasdan muddati tugagan reja osilib qolmaydi', async () => {
    const a = await sending({ endsAt: new Date(Date.now() - 500) });
    await queue.sendBatches();
    expect(sentTo).toEqual([]);
    expect((await repo().findOneByOrFail({ id: a.id })).botStatus).toBe('cancelled');
  });

  it('Telegram «sekinroq» desa hech kimning urinishi sanalmaydi — necha marta bo‘lsa ham', async () => {
    const a = await sending();
    for (let i = 0; i < 5; i += 1) {
      answers = ['slow'];
      await queue.sendBatches();
    }
    const rows = await deliveries(a.id);
    expect(rows.every((r) => r.status === 'pending' && r.attempts === 0 && !r.claimedAt)).toBe(true);
    await queue.sendBatches();
    expect(sentTo).toHaveLength(4);
  });

  it('server xatosi faqat urinilgan mijozga sanaladi; uchinchisida «yetmadi»', async () => {
    const a = await sending();
    answers = ['retry'];
    await queue.sendBatches();
    expect((await deliveries(a.id)).map((r) => r.attempts).sort()).toEqual([0, 0, 0, 1]);
    await queue.sendBatches();
    expect(sentTo).toHaveLength(3);
    for (let i = 0; i < 2; i += 1) {
      await ds.query(`UPDATE announcement_deliveries SET claimed_at = NULL`);
      answers = ['retry'];
      await queue.sendBatches();
    }
    expect((await deliveries(a.id)).filter((r) => r.status === 'failed')).toHaveLength(1);
  });

  it('boshqa odamlarga atalgan e’lonlar mijozniki o‘rnini egallamaydi', async () => {
    for (let i = 0; i < 10; i += 1)
      await repo().save(
        repo().create({ companyId: COMPANY, title: `M${i}`, status: 'published', audience: 'customers', startsAt: new Date(Date.now() - 1000) }),
      );
    await repo().save(
      repo().create({ companyId: COMPANY, title: 'Hammaga', status: 'published', startsAt: new Date(Date.now() - HOUR) }),
    );
    expect((await cabinet.list(guest, 'uz')).map((a) => a.title)).toContain('Hammaga');
  });

  it('11-yangilik eskisini sahifadan yo‘qotmaydi', async () => {
    for (let i = 0; i < 11; i += 1)
      await repo().save(
        repo().create({ companyId: COMPANY, kind: 'news', title: `Y${i}`, status: 'published', startsAt: new Date(Date.now() - i * HOUR) }),
      );
    expect(await cabinet.list(guest, 'uz')).toHaveLength(11);
  });

  it('muddat qisqartirilsa reja ham tekshiriladi', async () => {
    const a = await admin.create(
      { title: 'A', status: 'published', startsAt: iso(-HOUR), sendToBot: true, botSendAt: iso(72 * HOUR) },
      null,
    );
    await expect(admin.update(a.id, { endsAt: iso(HOUR) })).rejects.toThrow();
  });

  it('qoralamaga qaytarilsa botga ketmaydi va natija chalkashmaydi', async () => {
    const a = await admin.create(
      { title: 'A', status: 'published', startsAt: iso(-HOUR), sendToBot: true, botSendAt: iso(72 * HOUR) },
      null,
    );
    const v = await admin.update(a.id, { status: 'draft' });
    expect(v.bot.status).toBeNull();
  });

  it('boshlanmasidan tugatilgan e’lonning matni tuzatiladi va qayta yonmaydi', async () => {
    const a = await admin.create({ title: 'A', status: 'published', startsAt: iso(24 * HOUR) }, null);
    const ended = await admin.end(a.id);
    const v = await admin.update(a.id, {
      title: 'B',
      startsAt: ended.startsAt.toISOString(),
      endsAt: ended.endsAt!.toISOString(),
    });
    expect(v).toMatchObject({ title: 'B', phase: 'ended' });
  });

  describe('aksiya kodi', () => {
    const promo = (over: Partial<Promotion> = {}) =>
      ds.getRepository(Promotion).save(
        ds.getRepository(Promotion).create({
          companyId: COMPANY, name: 'Qish', kind: 'code', code: 'QISH25', rewardType: 'percent', rewardValue: '25', ...over,
        }),
      );
    const withCode = () => admin.create({ title: '25% chegirma', body: 'QISH25 kodi bilan', status: 'published' }, null);

    it('aksiya to‘xtasa e’loni mijozdan olinadi, davom etsa qaytadi', async () => {
      const p = await promo();
      const a = await withCode();
      expect(a).toMatchObject({ phase: 'active', promoStopped: false });
      expect(await cabinet.list(guest, 'uz')).toHaveLength(1);
      await ds.getRepository(Promotion).update(p.id, { isActive: false });
      expect(await cabinet.list(guest, 'uz')).toEqual([]);
      expect((await admin.list()).items[0]).toMatchObject({ phase: 'ended', promoStopped: true });
      await ds.getRepository(Promotion).update(p.id, { isActive: true });
      expect(await cabinet.list(guest, 'uz')).toHaveLength(1);
    });

    it('tugagan yoki limiti tugagan aksiya — olinadi; boshlanmagani — turadi', async () => {
      const p = await promo({ startsAt: new Date(Date.now() + HOUR) });
      await withCode();
      expect(await cabinet.list(guest, 'uz')).toHaveLength(1);
      await ds.getRepository(Promotion).update(p.id, { startsAt: null, endsAt: new Date(Date.now() - 1000) });
      expect(await cabinet.list(guest, 'uz')).toEqual([]);
      await ds.getRepository(Promotion).update(p.id, { endsAt: null, totalLimit: 0 });
      expect(await cabinet.list(guest, 'uz')).toEqual([]);
    });

    it('matnda ishlaydigan boshqa kod bo‘lsa — turadi', async () => {
      await promo({ isActive: false });
      await promo({ code: 'BAHOR20' });
      await admin.create({ title: 'QISH25 tugadi, endi BAHOR20', status: 'published' }, null);
      expect(await cabinet.list(guest, 'uz')).toHaveLength(1);
    });

    it('yarim yuborilgan e’lon aksiya to‘xtagach qolganlarga ketmaydi', async () => {
      await promo({ isActive: false });
      const a = await sending({ body: 'QISH25' });
      await queue.sendBatches();
      expect(sentTo).toEqual([]);
      expect((await admin.get(a.id)).bot).toMatchObject({ status: 'cancelled', pending: 0 });
    });
  });

  it('bot xabari HTML buzilmaydi', () => {
    const c = botCaption({ title: 'A & B'.repeat(20), body: 'x & y '.repeat(130), endsAt: new Date() }, 'uz');
    expect(c.endsWith('</blockquote>')).toBe(true);
    // Telegram tegsiz va qochirilmagan belgini sanaydi — eng uzun matn ham sig'adi.
    const longest = botCaption({ title: 'a'.repeat(120), body: 'b'.repeat(800), endsAt: new Date() }, 'ru');
    expect(longest.replace(/<[^>]+>/g, '').length).toBeLessThanOrEqual(1024);
  });
});
