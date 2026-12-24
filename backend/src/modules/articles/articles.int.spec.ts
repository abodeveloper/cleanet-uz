import { existsSync } from 'fs';
import { join } from 'path';
import sharp from 'sharp';
import { DataSource } from 'typeorm';
import type { TenantService } from '../../common/services/tenant.service';
import { Announcement } from '../../entities/announcement.entity';
import { Article } from '../../entities/article.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Service } from '../../entities/service.entity';
import { Articles1798800000000 } from '../../migrations/1798800000000-Articles';
import type { SystemTextService } from '../ai-assistant/llm/system-text.service';
import { AnnouncementsService } from '../announcements/announcements.service';
import { liveAnnouncementsFor } from '../announcements/announcement-queries';
import { CustomerAppArticlesService } from '../customer-app/customer-app-articles.service';
import { ArticlesService } from './articles.service';

const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_articles`,
};
const COMPANY = '77777777-1111-4777-8777-777777777777';
const OTHER = '77777777-2222-4777-8777-777777777777';
let ds: DataSource;
let current = COMPANY;
let admin: ArticlesService;
let announcements: AnnouncementsService;
let cabinet: CustomerAppArticlesService;
let aiAnswer: string | null = null;
let customers: Customer[] = [];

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
  for (const [id, name] of [[COMPANY, 'Sinov'], [OTHER, 'Boshqa']])
    await ds.getRepository(Company).save(ds.getRepository(Company).create({ id, name, telegramBotToken: 'soxta' }));
  for (let i = 0; i < 2; i += 1)
    customers.push(
      await ds.getRepository(Customer).save(
        ds.getRepository(Customer).create({ companyId: COMPANY, fullName: `M${i}`, phoneNumber: `+99890111111${i}` }),
      ),
    );
  const tenant = { requireCompanyId: () => current } as unknown as TenantService;
  const ai = {
    write: (_c: string, i: { accept: (t: string) => boolean }) =>
      Promise.resolve(aiAnswer && i.accept(aiAnswer) ? aiAnswer : null),
  } as unknown as SystemTextService;
  admin = new ArticlesService(tenant, ds, ds.getRepository(Article), ai);
  announcements = new AnnouncementsService(tenant, ds, ds.getRepository(Announcement), ds.getRepository(Service));
  cabinet = new CustomerAppArticlesService(ds, ds.getRepository(Article));
});
afterAll(async () => {
  await ds?.destroy();
});
beforeEach(async () => {
  current = COMPANY;
  aiAnswer = null;
  await ds.query('DELETE FROM announcements');
  await ds.query('DELETE FROM customer_order_requests');
  await ds.query('DELETE FROM articles');
});

const guest = { kind: 'guest', companyId: COMPANY } as never;
const as = (c: Customer) => ({ kind: 'customer', ctx: { companyId: COMPANY, customerId: c.id } }) as never;
const body = { title: 'Gilam', summary: 'Bir gap', sections: [{ title: 'Birinchi', text: 'Matn' }] };
const vehicle = (articleId: string) => ds.getRepository(Announcement).findOneBy({ articleId });

describe('maqolalar bazada', () => {
  it('migratsiya entity bilan bir xil va qaytariladi', async () => {
    const runner = ds.createQueryRunner();
    const m = new Articles1798800000000();
    try {
      await m.down(runner);
      expect(await runner.hasTable('articles')).toBe(false);
      await m.up(runner);
      await m.up(runner);
      expect(await runner.hasTable('article_views')).toBe(true);
    } finally {
      await runner.release();
    }
    const diff = (await ds.driver.createSchemaBuilder().log()).upQueries.map((q) => q.query);
    // Cheklov va indeks NOMLARI farq qiladi (loyihadagi odat); ustun va jadval — yo'q.
    const shape = /CREATE TABLE|DROP TABLE|(ADD|DROP) "|(ADD|DROP|ALTER) COLUMN/;
    expect(diff.filter((q) => /article/i.test(q) && shape.test(q))).toEqual([]);
  });

  it('yozish → mijoz o‘qiydi → murojaat → buyurtma', async () => {
    const a = await admin.create({ ...body, status: 'published' }, null);
    await admin.create({ ...body, title: 'Qoralama' }, null);
    expect((await cabinet.list(guest, 'uz')).map((x) => x.title)).toEqual(['Gilam']);
    expect(await cabinet.one(guest, a.id, 'uz')).toMatchObject({ minutes: 1, sections: [{ title: 'Birinchi' }] });
    await cabinet.seen(guest, a.id);
    await cabinet.seen(as(customers[0]), a.id);
    await cabinet.seen(as(customers[0]), a.id);
    const [r] = await ds.query(
      `INSERT INTO customer_order_requests (company_id, customer_id, status, source) VALUES ($1, $2, 'new', 'customer_app') RETURNING id`,
      [COMPANY, customers[1].id],
    );
    await cabinet.attachRequest({ companyId: COMPANY, customerId: customers[1].id } as never, a.id, r.id);
    expect((await admin.get(a.id)).stats).toEqual({ views: 2, requests: 1, orders: 0 });
    await ds.query(`UPDATE customer_order_requests SET status = 'converted' WHERE id = $1`, [r.id]);
    expect((await admin.list()).items.find((x) => x.id === a.id)?.stats.orders).toBe(1);
    await admin.update(a.id, { status: 'draft' });
    expect(await cabinet.list(guest, 'uz')).toEqual([]);
    await expect(cabinet.one(guest, a.id, 'uz')).rejects.toThrow('topilmadi');
  });

  it('matnsiz chiqarilmaydi, qoralama bo‘lib saqlanadi; tahrir chiqqan kunni o‘zgartirmaydi', async () => {
    await expect(admin.create({ title: 'A', status: 'published' }, null)).rejects.toThrow('matnini');
    await admin.create({ title: 'A' }, null);
    const a = await admin.create({ ...body, status: 'published' }, null);
    const again = await admin.update(a.id, { title: 'Yangi nom' });
    expect(again.publishedAt).toEqual(a.publishedAt);
  });

  it('boshqa korxona ko‘rmaydi, o‘zgartirmaydi va rasmini ololmaydi', async () => {
    const a = await admin.create({ ...body, status: 'published' }, null);
    current = OTHER;
    expect((await admin.list()).items).toEqual([]);
    await expect(admin.update(a.id, { title: 'X' })).rejects.toThrow('topilmadi');
    await expect(admin.remove(a.id)).rejects.toThrow('topilmadi');
    await expect(
      admin.create({ ...body, photo: `/uploads/articles/${COMPANY}/a.jpg` }, null),
    ).rejects.toThrow('Rasm topilmadi');
    expect(await cabinet.list({ kind: 'guest', companyId: OTHER } as never, 'uz')).toEqual([]);
  });

  it('almashtirilgan va o‘chirilgan rasm fayli diskda qolmaydi', async () => {
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer();
    const [one, two] = [await admin.uploadPhoto(png), await admin.uploadPhoto(png)];
    const file = (u: string) => join(process.cwd(), u);
    const a = await admin.create({ ...body, photo: one.url, sections: [{ text: 'M', photo: two.url }] }, null);
    await admin.update(a.id, { photo: null });
    expect([existsSync(file(one.url)), existsSync(file(two.url))]).toEqual([false, true]);
    await admin.remove(a.id);
    expect(existsSync(file(two.url))).toBe(false);
  });

  it('botga: bitta xabar, tahrir unga o‘tadi, e’lonlarda ko‘rinmaydi, qoralamada bekor', async () => {
    const a = await admin.create({ ...body, status: 'published', sendToBot: true }, null);
    expect(a.bot.status).toBe('scheduled');
    await admin.update(a.id, { title: 'Tuzatildi' });
    expect(await vehicle(a.id)).toMatchObject({ title: 'Tuzatildi', body: 'Bir gap', botStatus: 'scheduled' });
    expect((await announcements.list()).items).toEqual([]);
    await expect(announcements.get((await vehicle(a.id))!.id)).rejects.toThrow('topilmadi');
    expect(await liveAnnouncementsFor(ds.getRepository(Announcement), COMPANY, false)).toEqual([]);
    await admin.update(a.id, { status: 'draft' });
    expect(await vehicle(a.id)).toBeNull();
  });

  it('yuborilgan xabar qayta yuborilmaydi va tahrirda o‘zgarmaydi; yuborilayotganini o‘chirib bo‘lmaydi', async () => {
    const a = await admin.create({ ...body, status: 'published', sendToBot: true }, null);
    await ds.query(`UPDATE announcements SET bot_status = 'sending', bot_started_at = now()`);
    await expect(admin.remove(a.id)).rejects.toThrow('yuborilmoqda');
    await ds.query(`UPDATE announcements SET bot_status = 'sent'`);
    await admin.update(a.id, { title: 'Yangi', sendToBot: true });
    expect(await vehicle(a.id)).toMatchObject({ title: 'Gilam', botStatus: 'sent' });
    await admin.remove(a.id);
    expect(await vehicle(a.id)).toBeNull();
  });

  it('haftalik 2 ta chegara e’lon bilan umumiy; oshsa maqola ham saqlanmaydi', async () => {
    await announcements.create({ title: 'E', status: 'published', sendToBot: true }, null);
    await admin.create({ ...body, status: 'published', sendToBot: true }, null);
    await expect(admin.create({ ...body, status: 'published', sendToBot: true }, null)).rejects.toThrow('haftasiga');
    expect((await admin.list()).items).toHaveLength(1);
    await admin.create({ ...body, status: 'published' }, null);
  });

  it('AI qoralamasi saqlanmaydi; javob yaroqsiz bo‘lsa sababi aytiladi', async () => {
    aiAnswer = JSON.stringify({ title: 'T', summary: 'S', sections: [{ title: 'a', text: 'b' }, { title: 'c', text: 'd' }] });
    expect((await admin.aiDraft('Gilamni asrash')).sections).toHaveLength(2);
    expect((await admin.list()).items).toEqual([]);
    aiAnswer = 'bilmadim';
    await expect(admin.aiDraft('Gilamni asrash')).rejects.toThrow('AI hozir');
    await expect(admin.aiDraft('  ')).rejects.toThrow('mavzuni');
  });
});
