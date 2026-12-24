import { randomUUID } from 'crypto';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantReminder } from '../../../entities/assistant-reminder.entity';
import { AssistantThread } from '../../../entities/assistant-thread.entity';
import { AssistantAlertsService } from '../actions/assistant-alerts.service';
import { AssistantReminderService } from '../actions/assistant-reminder.service';
import { AssistantThreadsService } from './assistant-threads.service';

/** Suhbatlar ro'yxati va eslatmani tahrirlash haqiqiy bazada. */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_ai_threads`,
};
const userOf = (n: number) =>
  ({
    userId: `99999999-8888-4888-8888-8888888888b${n}`,
    companyId: '99999999-8888-4888-8888-8888888888a0',
    role: UserRole.OPERATOR,
  }) as AuthUser;
const me = userOf(1);
const other = userOf(2);

let ds: DataSource;
let threads: AssistantThreadsService;
let alerts: AssistantAlertsService;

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
  if (exists.length === 0)
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  threads = new AssistantThreadsService(ds.getRepository(AssistantThread));
  const none = { listOpen: () => Promise.resolve([]) };
  alerts = new AssistantAlertsService(
    new AssistantReminderService(
      ds,
      ds.getRepository(AssistantReminder),
      {} as never,
      {} as never,
    ),
    none as never,
    none as never,
  );
}, 60_000);
beforeEach(() => ds.query('TRUNCATE assistant_threads, assistant_reminders'));
afterAll(async () => {
  await ds?.destroy();
});

const talk = (question: string, answer: string) => [
  { id: 'a', role: 'user', text: question },
  { id: 'b', role: 'assistant', text: answer },
];
const hoursAgo = (n: number) =>
  new Date(Date.now() - n * 3600_000).toISOString();

describe('suhbatlar', () => {
  it('qidiruv xabar matnidan topadi va joyini ko‘rsatadi; maydon nomidan emas', async () => {
    const id = randomUUID();
    await threads.save(me, id, {
      messages: talk('Tushum qancha?', '**Kassa** to‘liq yopilgan'),
    });
    await threads.save(me, randomUUID(), { messages: talk('Salom', 'Salom!') });
    const found = await threads.list(me, "TO'LIQ");
    expect(found.map((f) => f.id)).toEqual([id]);
    expect(found[0].snippet).toBe('Kassa to‘liq yopilgan');
    expect(await threads.list(me, 'assistant')).toEqual([]);
    expect(await threads.list(me, '100%')).toEqual([]);
    expect(await threads.list(other, 'tushum')).toEqual([]);
  });

  it('nom berish, o‘chirish va qaytarish vaqtni o‘zgartirmaydi', async () => {
    const id = randomUUID();
    await threads.save(me, id, {
      messages: talk('Savol', 'Javob'),
      updatedAt: hoursAgo(50),
    });
    const [before] = await threads.list(me);
    await threads.rename(me, id, 'Kassa');
    await threads.remove(me, id);
    expect(await threads.list(me)).toEqual([]);
    await threads.restore(me, id);
    const [after] = await threads.list(me);
    expect(after).toMatchObject({
      title: 'Kassa',
      updatedAt: before.updatedAt,
    });
  });

  it('o‘chirilgan suhbatni eski nusxa tiriltirmaydi, yangi savol esa davom ettiradi', async () => {
    const id = randomUUID();
    const messages = talk('Savol', 'Javob');
    await threads.save(me, id, { messages, updatedAt: hoursAgo(5) });
    await threads.remove(me, id);
    await expect(
      threads.save(me, id, { messages, updatedAt: hoursAgo(5) }),
    ).rejects.toMatchObject({ status: 410 });
    await expect(threads.save(me, id, { messages })).rejects.toMatchObject({
      status: 410,
    });
    expect(await threads.list(me)).toEqual([]);
    await threads.save(me, id, {
      messages,
      updatedAt: new Date(Date.now() + 5).toISOString(),
    });
    expect(await threads.list(me)).toHaveLength(1);
  });
});

describe('eslatma ro‘yxatdan', () => {
  const at = (minutes: number) =>
    new Date(Date.now() + minutes * 60_000).toISOString();

  it('qo‘yiladi va tahrirlanadi; begona va yuborilgani tegilmaydi', async () => {
    await alerts.addReminder(
      { text: '  Kassani   tekshir ', dueAt: at(30) },
      me,
    );
    const [r] = await alerts.list(me);
    expect(r).toMatchObject({
      kind: 'reminder',
      text: 'Kassani tekshir',
      orderId: null,
    });
    const next = { text: 'Hisobot', dueAt: at(90) };
    await expect(
      alerts.updateReminder(r.id, next, other),
    ).rejects.toMatchObject({ status: 404 });
    await alerts.updateReminder(r.id, next, me);
    expect((await alerts.list(me))[0]).toMatchObject(next);
    await ds.query('UPDATE assistant_reminders SET sent_at = now()');
    await expect(alerts.updateReminder(r.id, next, me)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('bo‘sh matn, o‘tgan vaqt va bir yildan uzoq — rad', async () => {
    for (const bad of [
      { text: '  ', dueAt: at(30) },
      { text: 'x', dueAt: at(-1) },
      { text: 'x', dueAt: at(367 * 1440) },
      { text: 'x', dueAt: 'buzuq' },
    ])
      await expect(alerts.addReminder(bad, me)).rejects.toMatchObject({
        status: 400,
      });
  });
});
