import { join } from 'path';
import { DataSource } from 'typeorm';
import { CustomerSmsGroupsToTopics1794600000000 } from '../../migrations/1794600000000-CustomerSmsGroupsToTopics';

/**
 * «Mijozlarga xabarlar» migratsiyasi: o'chirilgan SMS guruhi mavzu SMS'iga
 * ko'chadi, guruhlarda faqat «Kirish kodlari» ma'nosi qoladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_sms_groups_mig`,
};
const A = '11111111-1111-1111-1111-1111111111a1';
const B = '11111111-1111-1111-1111-1111111111b2';
const C = '11111111-1111-1111-1111-1111111111c3';
let ds: DataSource;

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
});

afterAll(async () => {
  await ds?.destroy();
});

it('o‘chirilgan guruh mavzu SMS’iga ko‘chadi; aralash mavzu yoqiq qoladi', async () => {
  await ds.query(
    `INSERT INTO companies (id, name, customer_sms_groups) VALUES
       ($1, 'A', '["order","schedule","codes"]'),
       ($2, 'B', '["money"]'),
       ($3, 'C', NULL)`,
    [A, B, C],
  );
  // B'da Telegram sozlamasi bor — saqlanishi kerak.
  await ds.query(
    `INSERT INTO company_notification_settings (company_id, preferences)
     VALUES ($1, '{"customer_ready": {"telegram": false}}')`,
    [B],
  );
  const runner = ds.createQueryRunner();
  await new CustomerSmsGroupsToTopics1794600000000().up(runner);
  await runner.release();

  const prefs = async (id: string) =>
    (
      (await ds.query(
        `SELECT preferences FROM company_notification_settings WHERE company_id = $1`,
        [id],
      )) as { preferences: Record<string, Record<string, boolean>> }[]
    )[0]?.preferences;
  const groups = async (id: string) =>
    (
      (await ds.query(
        `SELECT customer_sms_groups AS g FROM companies WHERE id = $1`,
        [id],
      )) as {
        g: string[] | null;
      }[]
    )[0].g;

  // A: faqat «money» o'chiq — qarz mavzusi SMS'siz; holat (order+money) yoqiq.
  expect(await prefs(A)).toEqual({ customer_debt: { sms: false } });
  expect(await groups(A)).toBeNull();

  // B: faqat «money» yoqiq — order/schedule mavzulari SMS'siz, kodlar yo'q.
  expect(await prefs(B)).toEqual({
    customer_pickup: { sms: false },
    customer_onsite_visit: { sms: false },
    customer_delivery: { sms: false },
    customer_ready: { telegram: false, sms: false },
  });
  expect(await groups(B)).toEqual(['order', 'schedule', 'money']);

  // C: tegilmaydi.
  expect(await prefs(C)).toBeUndefined();
  expect(await groups(C)).toBeNull();
});
