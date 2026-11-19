import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { OrderRequestNote } from '../../entities/order-request-note.entity';
import { User } from '../../entities/user.entity';
import { aiPausedNow, aiShouldAnswer } from './instagram-ai-rules';
import { instagramAiActiveSql } from './instagram-conversations-rules';
import { InstagramConversationsService } from './instagram-conversations.service';

/**
 * «Yozishmalar»: ko'rinishlar to'g'ri ajraladi, ENG UZOQ KUTGAN tepada,
 * javob berilgani (AI ham) «kutmoqda» emas, AI holatining SQL aksi kod
 * bilan bir xil, ichki izoh yoziladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_ig_conversations`,
};
const COMPANY = '55555555-5555-5555-5555-555555555555';
const IG = '178414000000009';

let ds: DataSource;
let service: InstagramConversationsService;
let op: User;
let mid = 0;

async function ensureTestDatabase(): Promise<void> {
  const admin = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await admin.initialize();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [
    DB.database,
  ]);
  if (exists.length === 0) await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
}

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);

async function conversation(
  igsid: string,
  msgs: { dir: 'in' | 'out'; ago: number; ai?: boolean; byOp?: boolean }[],
  patch: Partial<CustomerOrderRequest> = {},
) {
  const repo = ds.getRepository(CustomerOrderRequest);
  const r = await repo.save(
    repo.create({
      companyId: COMPANY,
      source: 'instagram',
      status: 'pending',
      services: [],
      preferredWhen: 'agree',
      newCustomer: false,
      instagramAccountId: IG,
      instagramSenderId: igsid,
      instagramUsername: igsid,
      ...patch,
    }),
  );
  for (const m of msgs) {
    await ds.getRepository(InstagramMessage).save(
      ds.getRepository(InstagramMessage).create({
        companyId: COMPANY,
        mid: `m${++mid}`,
        igAccountId: IG,
        igsid,
        direction: m.dir,
        text: `${m.dir} ${m.ago}`,
        attachments: [],
        sentAt: minutesAgo(m.ago),
        requestId: r.id,
        byAi: !!m.ai,
        sentById: m.byOp ? op.id : null,
      }),
    );
  }
  return r;
}

beforeAll(async () => {
  await ensureTestDatabase();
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
      instagramAiEnabled: true,
      timingRules: { lead_response_minutes: 15 },
    }),
  );
  op = await ds.getRepository(User).save(
    ds.getRepository(User).create({
      companyId: COMPANY,
      fullName: 'Operator Ali',
      phone: '+998933330011',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  service = new InstagramConversationsService(
    ds.getRepository(CustomerOrderRequest),
    ds.getRepository(OrderRequestNote),
    ds.getRepository(Company),
    { requireCompanyId: () => COMPANY } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  await ds.query('DELETE FROM instagram_messages');
  await ds.query('DELETE FROM order_request_notes');
  await ds.query('DELETE FROM customer_order_requests');
});

describe('Yozishmalar ro‘yxati', () => {
  it('«Javob kutmoqda» — eng uzoq kutgan tepada, AI javob bergani yo‘q', async () => {
    const old = await conversation('a', [{ dir: 'in', ago: 40 }, { dir: 'out', ago: 35, ai: true }, { dir: 'in', ago: 30 }, { dir: 'in', ago: 5 }]);
    const fresh = await conversation('b', [{ dir: 'in', ago: 10 }]);
    await conversation('c', [{ dir: 'in', ago: 50 }, { dir: 'out', ago: 49, ai: true }]);
    const res = await service.list('waiting', op.id);
    expect(res.items.map((i) => i.id)).toEqual([old.id, fresh.id]);
    // Kutish — javobdan keyingi BIRINCHI xabardan (30 daqiqa), oxirgisidan emas.
    const since = new Date(res.items[0].waitingSince!).getTime();
    expect(Math.round((Date.now() - since) / 60_000)).toBe(30);
    expect(res.slaMinutes).toBe(15);
    expect(res.counts.waiting).toBe(2);
    expect(res.counts.open).toBe(3);
  });

  it('mas’ulsiz / meniki / keyinroq / yopilgan', async () => {
    const mine = await conversation('a', [{ dir: 'in', ago: 3 }], { ownerId: undefined });
    await ds.getRepository(CustomerOrderRequest).update({ id: mine.id }, { ownerId: op.id });
    const free = await conversation('b', [{ dir: 'in', ago: 4 }]);
    const later = await conversation('c', [{ dir: 'in', ago: 4 }], {
      callbackAt: new Date(Date.now() + 3_600_000),
    });
    const closed = await conversation('d', [{ dir: 'in', ago: 4 }], { status: 'declined' });
    expect((await service.list('mine', op.id)).items.map((i) => i.id)).toEqual([mine.id]);
    expect((await service.list('unassigned', op.id)).items.map((i) => i.id)).toEqual([free.id]);
    expect((await service.list('later', op.id)).items.map((i) => i.id)).toEqual([later.id]);
    expect((await service.list('closed', op.id)).items.map((i) => i.id)).toEqual([closed.id]);
    const counts = await service.counts(COMPANY, op.id);
    expect(counts).toMatchObject({ mine: 1, unassigned: 1, later: 1, waiting: 2 });
    const item = (await service.list('mine', op.id)).items[0];
    expect(item.owner).toEqual({ id: op.id, fullName: 'Operator Ali' });
  });

  it('qidiruv — username bo‘yicha', async () => {
    await conversation('dilnoza_a', [{ dir: 'in', ago: 3 }]);
    await conversation('jasur', [{ dir: 'in', ago: 3 }]);
    const res = await service.list('open', op.id, { q: 'dilnoza' });
    expect(res.items.map((i) => i.username)).toEqual(['dilnoza_a']);
  });
});

describe('AI holati — SQL = kod', () => {
  it('har xil holatlar', async () => {
    const resumed = minutesAgo(20);
    const cases = await Promise.all([
      conversation('p1', [{ dir: 'in', ago: 5 }]), // faol
      conversation('p2', [{ dir: 'in', ago: 9 }, { dir: 'out', ago: 8, byOp: true }]), // operator yozgan
      conversation('p3', [{ dir: 'out', ago: 30, byOp: true }, { dir: 'in', ago: 5 }], { aiResumedAt: resumed }), // qaytarilgan
      conversation('p4', [{ dir: 'in', ago: 5 }], { aiPausedAt: minutesAgo(2) }), // to'xtatilgan
      conversation('p5', [{ dir: 'in', ago: 5 }], { aiPausedAt: minutesAgo(30), aiResumedAt: resumed }),
      conversation('p6', [{ dir: 'in', ago: 5 }], { status: 'converted' }),
    ]);
    const rows: { id: string; active: boolean }[] = await ds.query(
      `SELECT r.id, ${instagramAiActiveSql('r', 'co')} AS active
         FROM customer_order_requests r JOIN companies co ON co.id = r.company_id`,
    );
    for (const r of cases) {
      const humanReplied =
        (await ds.query(
          `SELECT 1 FROM instagram_messages WHERE request_id = $1 AND direction = 'out'
              AND NOT by_ai AND ($2::timestamptz IS NULL OR sent_at > $2)`,
          [r.id, r.aiResumedAt ?? null],
        )).length > 0;
      const expected = aiShouldAnswer({
        enabled: true,
        requestOpen: r.status === 'pending',
        humanReplied,
        paused: aiPausedNow(r.aiPausedAt ?? null, r.aiResumedAt ?? null),
      });
      expect(rows.find((x) => x.id === r.id)?.active).toBe(expected);
    }
    expect(rows.filter((x) => x.active)).toHaveLength(3);
  });
});

describe('ichki izoh', () => {
  it('yoziladi, muallif bilan qaytadi, xabarlar jadvaliga tushmaydi', async () => {
    const r = await conversation('n1', [{ dir: 'in', ago: 3 }]);
    const notes = await service.addNote(r.id, '  10% berishimiz mumkin ', op.id);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ text: '10% berishimiz mumkin', author: { fullName: 'Operator Ali' } });
    const msgs = await ds.getRepository(InstagramMessage).count({ where: { requestId: r.id } });
    expect(msgs).toBe(1);
    await expect(service.addNote(r.id, '   ', op.id)).rejects.toThrow();
  });

  it('tez javoblar tozalanib saqlanadi', async () => {
    const saved = await service.saveQuickReplies([
      { title: 'Narx', text: '1 m² — 15 000 so‘m' },
      { title: '', text: 'bo‘sh nom' },
      { title: 'Manzil', text: '' },
    ]);
    expect(saved.map((q) => q.title)).toEqual(['Narx']);
    expect(await service.quickReplies()).toEqual(saved);
  });
});
