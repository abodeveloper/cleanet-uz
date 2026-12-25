import { DataSource } from 'typeorm';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantMemory } from '../../../entities/assistant-memory.entity';
import { AssistantMemories1799900000000 } from '../../../migrations/1799900000000-AssistantMemories';
import { AssistantMemoryService } from './assistant-memory.service';
import { MEMORY_MAX } from './memory-rules';

/** Haqiqiy Postgres, jadval MIGRATSIYADAN — entity bilan mosligi ham tekshiriladi. */
let ds: DataSource;
let memory: AssistantMemoryService;
const uid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const person = (id: string, companyId = uid(9)) =>
  ({
    userId: id,
    sub: id,
    companyId,
    role: UserRole.OPERATOR,
    fullName: 'Aziz Karimov',
  }) as AuthUser;
const me = person(uid(1));

const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_ai_memory`,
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
    entities: [AssistantMemory],
    installExtensions: true,
  });
  await ds.initialize();
  await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
  const runner = ds.createQueryRunner();
  const migration = new AssistantMemories1799900000000();
  await migration.down(runner);
  await migration.up(runner);
  await runner.release();
  memory = new AssistantMemoryService(ds.getRepository(AssistantMemory));
}, 60_000);

afterAll(() => ds?.destroy());

const say = async (m: string, before?: string, user = me) =>
  (
    await memory.answer(
      m,
      user,
      'uz-latn',
      before ? { role: 'assistant', text: before } : undefined,
    )
  )?.text ?? null;

it('saqlanadi, takrorlanmaydi, faqat o‘ziga ko‘rinadi va o‘chadi', async () => {
  const saved = await say('Eslab qol: javobni qisqa yoz');
  expect(saved).toMatch(/Eslab qoldim: «Javobni qisqa yoz»/);
  await say('Eslab qol: Javobni qisqa yoz.');
  await say('Meni Abdulloh deb chaqir');
  await say('Meni Abbos deb chaqir');
  const mine = await memory.list(me);
  expect(mine).toHaveLength(2);
  expect(mine.map((m) => m.text)).toContain('Meni Abbos deb chaqir');

  // Hamkasb va boshqa korxona: ko'rmaydi, id ni bilsa ham o'chira olmaydi.
  for (const other of [person(uid(2)), person(uid(1), uid(8))]) {
    expect(await memory.list(other)).toEqual([]);
    await expect(memory.remove(mine[0].id, other)).rejects.toThrow();
  }
  expect(await say('Abbos haqidagini unut')).toMatch(/Unutdim: «Meni Abbos/);
  expect(await say('Buni unut', 'boshqa gap')).toMatch(/Qaysi birini/);
  expect(await memory.list(me)).toHaveLength(1);
});

it('chegara: ortig‘i saqlanmaydi, sababi aytiladi', async () => {
  const u = person(uid(3));
  for (let i = 0; i < MEMORY_MAX; i++) await memory.add(`gap raqami ${i}`, u);
  await expect(memory.add('yana bitta', u)).rejects.toThrow(/to‘ldi/);
  expect(await say('Eslab qol: yana bitta', undefined, u)).toMatch(/to‘ldi/);
  expect(await memory.list(u)).toHaveLength(MEMORY_MAX);
});
