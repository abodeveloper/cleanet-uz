import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { TelegramChatMessage } from '../../entities/telegram-chat-message.entity';
import { LeadNudgeService } from './lead-nudge.service';

/** Jim qolgan mijozga BITTA eslatma: kimga ketadi va kimga yo'q (haqiqiy baza). */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_lead_nudge`,
};
const COMPANY = '77777777-7777-7777-7777-777777777778';
// Toshkentda 11:00; mijoz kecha 14:00 da yozgan (21 soat).
const NOW = new Date('2026-12-26T06:00:00Z');
const before = (h: number) => new Date(NOW.getTime() - h * 3_600_000);

let ds: DataSource;
let service: LeadNudgeService;
const sent: [string, string][] = [];
const logged: string[] = [];
const requests = () => ds.getRepository(CustomerOrderRequest);

const carpet = {
  id: 's1',
  name: 'Gilam yuvish',
  itemName: 'Gilam',
  unitType: 'sq_meter',
  price: 15000,
  onSitePrice: null,
  workshop: true,
  onSite: false,
};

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
  service = new LeadNudgeService(
    requests(),
    ds.getRepository(Company),
    {
      instagramFacts: () =>
        Promise.resolve({
          services: [carpet],
          freeTrip: true,
          freeVisit: true,
        }),
    } as never,
    { aiChatOn: () => Promise.resolve(true) } as never,
    {
      outboundAi: (_c: string, _chat: string, text: string) => {
        logged.push(text);
        return Promise.resolve('m');
      },
    } as never,
    {
      sendMessage: (chat: string, text: string) => {
        sent.push([chat, text]);
        return Promise.resolve(true);
      },
    } as never,
    {
      sendNudge: (r: CustomerOrderRequest, text: string) => {
        sent.push([`ig:${r.instagramSenderId}`, text]);
        return Promise.resolve(true);
      },
    } as never,
  );
});
afterAll(() => ds?.destroy());

beforeEach(async () => {
  sent.length = 0;
  logged.length = 0;
  await ds.query('DELETE FROM telegram_chat_messages');
  await ds.query('DELETE FROM instagram_messages');
  await ds.query('DELETE FROM customer_order_requests');
  await ds.getRepository(Company).save({
    id: COMPANY,
    name: 'Sinov',
    telegramBotToken: '1:x',
    instagramAiEnabled: true,
    customerBotSettings: { ai: { enabled: true } } as never,
  });
});

const talk = async (
  chatId: string,
  lines: [dir: 'in' | 'out', text: string, hours: number, byAi?: boolean][],
  over: Partial<CustomerOrderRequest> = {},
) => {
  const r = await requests().save(
    requests().create({
      companyId: COMPANY,
      source: 'bot_chat',
      status: 'pending',
      chatId,
      services: [],
      preferredWhen: 'agree',
      newCustomer: false,
      ...over,
    }),
  );
  const repo = ds.getRepository(TelegramChatMessage);
  for (const [direction, text, h, byAi] of lines)
    await repo.save(
      repo.create({
        companyId: COMPANY,
        chatId,
        direction,
        text,
        sentAt: before(h),
        requestId: r.id,
        byAi: byAi ?? direction === 'out',
      }),
    );
  return r;
};
const asked: Parameters<typeof talk>[1] = [
  ['in', 'gilam 3x4 qancha', 21],
  ['out', '180 000 so‘m', 20.9],
];

it('narx so‘rab jim qolgan mijozga bitta eslatma, ikkinchi marta yo‘q', async () => {
  const r = await talk('1', asked);
  const was = (await requests().findOneByOrFail({ id: r.id })).updatedAt;
  expect(await service.run(NOW)).toBe(1);
  expect(sent).toEqual([['1', expect.stringContaining('Gilam yuvdirish')]]);
  expect(logged).toHaveLength(1);
  const row = await requests().findOneByOrFail({ id: r.id });
  expect(row.nudgedAt).toEqual(NOW);
  expect(row.updatedAt).toEqual(was);
  expect(await service.run(NOW)).toBe(0);
});

it('yuborilmaydi: rad etgan, kutayotgan, operator olgan, buyumi noma’lum, Kabinet', async () => {
  await talk('refused', [
    ...asked,
    ['in', 'kerak emas', 20.8],
    ['out', 'Tushunarli', 20.7],
  ]);
  await talk('waiting', [['in', 'gilam qancha', 21]]);
  await talk('operator', [
    ['in', 'gilam qancha', 21],
    ['out', 'Kelishdik', 20.9, false],
  ]);
  await talk('unknown', [
    ['in', 'salom', 21],
    ['out', 'Assalomu alaykum', 20.9],
  ]);
  await talk('kabinet:1', asked);
  await talk('fresh', [
    ['in', 'gilam qancha', 3],
    ['out', '15 000 so‘m', 2.9],
  ]);
  await talk('late', [
    ['in', 'gilam qancha', 25],
    ['out', '15 000 so‘m', 24.9],
  ]);
  expect(await service.run(NOW)).toBe(0);
  expect(sent).toEqual([]);
});

it('shu odamga yaqinda yuborilgan yoki korxona o‘chirgan — yuborilmaydi', async () => {
  await talk('1', [], { status: 'unreachable', nudgedAt: before(24 * 10) });
  await talk('1', asked);
  await talk('2', asked);
  await ds.getRepository(Company).update(COMPANY, {
    customerBotSettings: { ai: { enabled: true, nudge: false } } as never,
  });
  expect(await service.run(NOW)).toBe(0);
  await ds.getRepository(Company).update(COMPANY, {
    customerBotSettings: { ai: { enabled: true } } as never,
  });
  expect(await service.run(NOW)).toBe(1);
  expect(sent[0][0]).toBe('2');
});

it('Instagram: o‘z kanalida; raqamini yozgan mijozga — yo‘q', async () => {
  const ig = async (igsid: string, text: string, phone: string | null) => {
    const r = await talk('', [], {
      source: 'instagram',
      chatId: null,
      instagramAccountId: 'acc',
      instagramSenderId: igsid,
      customerPhone: phone,
    });
    for (const [dir, t, h] of [
      ['in', text, 21],
      ['out', 'Javob', 20.9],
    ] as const)
      await ds.query(
        `INSERT INTO instagram_messages (company_id, mid, ig_account_id, igsid, direction, text, sent_at, request_id, by_ai)
         VALUES ($1, $2, 'acc', $3, $4, $5, $6, $7, $8)`,
        [
          COMPANY,
          `${igsid}-${dir}`,
          igsid,
          dir,
          t,
          before(h),
          r.id,
          dir === 'out',
        ],
      );
  };
  await ig('a', 'gilam qancha', null);
  await ig('b', 'gilam bor, raqamim 901112233', '+998901112233');
  expect(await service.run(NOW)).toBe(1);
  expect(sent[0][0]).toBe('ig:a');
});
