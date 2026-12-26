import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { Service } from '../../entities/service.entity';
import { LeadBriefService } from './lead-brief.service';
import type { LeadBriefInput } from './customer-bot-ai.bridge';

/** Murojaat ochilganda AI: qachon chaqiriladi, nimani o'qiydi, nimani yozadi. */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_lead_brief`,
};
const COMPANY = 'aaaaaaaa-1111-4111-8111-111111111111';
let ds: DataSource;
let on = true;
const brief = jest.fn();
let service: LeadBriefService;
let mid = 0;
const ago = (min: number) => new Date(Date.now() - min * 60_000);
const repo = () => ds.getRepository(CustomerOrderRequest);
const read = (id: string) => repo().findOneByOrFail({ id });

const lead = () =>
  repo().save(
    repo().create({
      companyId: COMPANY,
      source: 'instagram',
      status: 'pending',
      services: [],
      preferredWhen: 'agree',
      newCustomer: false,
      instagramAccountId: 'ig1',
      instagramSenderId: `s${++mid}`,
      chatId: `t${mid}`,
    }),
  );
const ig = (r: CustomerOrderRequest, text: string, min: number) =>
  ds.getRepository(InstagramMessage).save(
    ds.getRepository(InstagramMessage).create({
      companyId: COMPANY,
      mid: `b${++mid}`,
      igAccountId: 'ig1',
      igsid: r.instagramSenderId!,
      direction: 'in',
      text,
      attachments: [],
      sentAt: ago(min),
      byAi: false,
    }),
  );
const tg = (r: CustomerOrderRequest, text: string, min: number, out = false) =>
  ds.query(
    `INSERT INTO telegram_chat_messages (company_id, chat_id, direction, text, sent_at, by_ai)
     VALUES ($1, $2, $3, $4, $5, false)`,
    [COMPANY, r.chatId, out ? 'out' : 'in', text, ago(min)],
  );
const answer = (count: number) => ({
  services: [
    { id: 'x', name: 'Gilam', itemName: 'Gilam', count, detail: `${count} ta` },
  ],
  addressText: 'Yunusobod 4',
  on: '2027-01-05',
  time: '10:00',
  summary: { wants: '2 ta gilam', agreed: null, open: null },
});
const age = (id: string) =>
  ds.query(
    `UPDATE customer_order_requests
        SET ai_brief = jsonb_set(ai_brief, '{at}', '"2026-01-01T00:00:00.000Z"') WHERE id = $1`,
    [id],
  );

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
  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }));
  await ds.query(
    `INSERT INTO services (company_id, name, item_name, unit_type, price_per_unit)
     VALUES ($1, 'Gilam yuvish', 'Gilam', 'sq_meter', 15000)`,
    [COMPANY],
  );
  service = new LeadBriefService(
    repo(),
    ds.getRepository(Company),
    ds.getRepository(Service),
    { requireCompanyId: () => COMPANY } as never,
    { aiChatOn: () => Promise.resolve(on) } as never,
    { brief } as never,
  );
});
afterAll(async () => {
  await ds?.destroy();
});
beforeEach(() => {
  on = true;
  brief.mockReset();
});

it('ikki kanal yozishmasi birga o‘qiladi, bo‘sh maydonlar to‘ladi', async () => {
  const r = await lead();
  await ig(r, '2 ta gilam bor', 30);
  await tg(r, 'Manzilingiz?', 20, true);
  await tg(r, 'Yunusobod 4', 10);
  brief.mockResolvedValue(answer(2));
  expect(await service.refresh(r.id, 'uz-latn')).toEqual({ updated: true });
  const [q] = brief.mock.calls[0] as [LeadBriefInput];
  expect(q.rows.map((x) => `${x.who}: ${x.text}`)).toEqual([
    'customer: 2 ta gilam bor',
    'operator: Manzilingiz?',
    'customer: Yunusobod 4',
  ]);
  expect(await read(r.id)).toMatchObject({
    services: [{ count: 2 }],
    addressText: 'Yunusobod 4',
    preferredOn: '2027-01-05',
    preferredTime: '10:00',
    aiBrief: { summary: { wants: '2 ta gilam' } },
  });
});

it('yangi xabar bo‘lmasa, salom bo‘lsa yoki AI o‘chiq bo‘lsa — chaqirilmaydi', async () => {
  const r = await lead();
  await ig(r, 'salom', 30);
  await service.refresh(r.id, 'uz-latn');
  expect(brief).not.toHaveBeenCalled();
  await ig(r, '2 ta gilam bor', 20);
  on = false;
  await service.refresh(r.id, 'uz-latn');
  expect(brief).not.toHaveBeenCalled();
  on = true;
  brief.mockResolvedValue(answer(2));
  await service.refresh(r.id, 'uz-latn');
  await age(r.id);
  await service.refresh(r.id, 'uz-latn');
  expect(brief).toHaveBeenCalledTimes(1);
  // Yangi xabar — yana bir marta; AI o'zi yozganini yangilaydi.
  await ig(r, 'yana bitta gilam ham bor ekan', 0);
  brief.mockResolvedValue(answer(3));
  await service.refresh(r.id, 'uz-latn');
  expect(brief).toHaveBeenCalledTimes(2);
  expect((await read(r.id)).services).toMatchObject([{ count: 3 }]);
});

it('ikki operator birga ochsa — bitta so‘rov; model o‘ylaganda yozilgani bosilmaydi', async () => {
  const r = await lead();
  await ig(r, '2 ta gilam bor', 20);
  await ig(r, 'qachon kelasiz?', 10);
  brief.mockImplementation(async () => {
    await repo().update({ id: r.id }, { addressText: 'Operator yozdi' });
    return answer(2);
  });
  await Promise.all([
    service.refresh(r.id, 'uz-latn'),
    service.refresh(r.id, 'uz-latn'),
  ]);
  expect(brief).toHaveBeenCalledTimes(1);
  expect((await read(r.id)).addressText).toBe('Operator yozdi');
});

it('model yiqilsa yoki murojaat yopilsa — xato chiqmaydi, hech narsa yozilmaydi', async () => {
  const r = await lead();
  await ig(r, '2 ta gilam bor', 20);
  await ig(r, 'qachon kelasiz?', 10);
  brief.mockRejectedValue(new Error('kvota'));
  expect(await service.refresh(r.id, 'uz-latn')).toEqual({ updated: false });
  // Darrov qayta urinilmaydi.
  await service.refresh(r.id, 'uz-latn');
  expect(brief).toHaveBeenCalledTimes(1);
  const other = await lead();
  await ig(other, '2 ta gilam bor', 20);
  await ig(other, 'qachon kelasiz?', 10);
  brief.mockImplementation(async () => {
    await repo().update({ id: other.id }, { status: 'declined' });
    return answer(2);
  });
  expect(await service.refresh(other.id, 'uz-latn')).toEqual({
    updated: false,
  });
  expect((await read(other.id)).services).toEqual([]);
});
