import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { Customer } from '../../entities/customer.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { kabinetChatId } from './customer-bot-ai-rules';
import { memoryStart, otherChannelRows } from './person-memory';

/**
 * Bitta odam — bitta xotira: botda, brauzer Kabinetida va Instagram'da yozgani
 * birga; begona yoki tasdiqlanmagan hisobniki aralashmaydi — haqiqiy baza.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_person_memory`,
};
const COMPANY = '88888888-8888-4888-8888-888888888888';
const OTHER = '99999999-9999-4999-8999-999999999999';

let ds: DataSource;
let mid = 0;
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

const person = (companyId: string, phone: string, chat: string | null) =>
  ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId,
      fullName: 'Kamola',
      phoneNumber: phone,
      telegramChatId: chat,
    }),
  );
const telegram = (companyId: string, chat: string, text: string, min: number) =>
  ds.query(
    `INSERT INTO telegram_chat_messages (company_id, chat_id, direction, text, sent_at, by_ai)
     VALUES ($1, $2, 'in', $3, $4, false)`,
    [companyId, chat, text, ago(min)],
  );
async function instagram(
  companyId: string,
  igsid: string,
  customerId: string | null,
  texts: [string, number][],
  matchCheck = false,
) {
  await ds.getRepository(CustomerOrderRequest).save(
    ds.getRepository(CustomerOrderRequest).create({
      companyId,
      source: 'instagram',
      status: 'not_order',
      services: [],
      preferredWhen: 'agree',
      newCustomer: false,
      customerId,
      instagramAccountId: 'ig1',
      instagramSenderId: igsid,
      customerMatchCheck: matchCheck,
    }),
  );
  for (const [text, min] of texts)
    await ds.getRepository(InstagramMessage).save(
      ds.getRepository(InstagramMessage).create({
        companyId,
        mid: `pm${++mid}`,
        igAccountId: 'ig1',
        igsid,
        direction: 'in',
        text,
        attachments: [],
        sentAt: ago(min),
        byAi: false,
      }),
    );
}

beforeAll(async () => {
  const admin = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await admin.initialize();
  const exists: unknown[] = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (!exists.length) await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  for (const id of [COMPANY, OTHER])
    await ds
      .getRepository(Company)
      .save(ds.getRepository(Company).create({ id, name: `Sinov ${id}` }));
});

afterAll(async () => {
  await ds?.destroy();
});

it('uch kanal birga; tasdiqlanmagan, begona va boshqa korxonaniki yo‘q', async () => {
  const me = await person(COMPANY, '+998901110001', '500');
  await telegram(COMPANY, '500', 'botda yozdim', 30);
  await telegram(COMPANY, kabinetChatId(me.id), 'kabinetda yozdim', 20);
  await instagram(COMPANY, 'mine', me.id, [
    ['instagramda yozdim', 40],
    ['', 39],
    ['eski gap', 60 * 24 * 20],
  ]);
  // Raqamimni yozgan begona kishi, tasdiqlanmagan.
  await instagram(COMPANY, 'stranger', me.id, [['men emasman', 10]], true);
  await instagram(COMPANY, 'nobody', null, [['notanish', 5]]);
  await telegram(COMPANY, '501', 'boshqa mijoz', 5);
  const twin = await person(OTHER, '+998901110001', null);
  await telegram(OTHER, '500', 'boshqa korxonada', 5);
  expect(twin.id).not.toBe(me.id);

  const read = async (
    current: Parameters<typeof otherChannelRows>[3],
    range: Partial<Parameters<typeof otherChannelRows>[4]> = {},
  ) =>
    (
      await otherChannelRows(ds.manager, COMPANY, me.id, current, {
        from: memoryStart(),
        ...range,
      })
    ).map((r) => `${r.channel}: ${r.text}`);

  expect(await read({ chatId: '500' })).toEqual([
    'kabinet: kabinetda yozdim',
    'instagram: instagramda yozdim',
  ]);
  expect(await read({ igAccountId: 'ig1', igsid: 'mine' })).toEqual([
    'kabinet: kabinetda yozdim',
    'telegram: botda yozdim',
  ]);
  expect(
    await read(
      { chatId: '500' },
      { from: ago(60 * 24 * 90), to: memoryStart(), onlyCustomer: true },
    ),
  ).toEqual(['instagram: eski gap']);
  expect(await read({ chatId: '500' }, { limit: 1 })).toHaveLength(1);
});
