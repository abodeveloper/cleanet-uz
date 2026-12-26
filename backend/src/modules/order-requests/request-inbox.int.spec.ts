import { randomUUID } from 'crypto';
import { PromotionsService } from '../promotions/promotions.service';
import { join } from 'path';
import { DataSource, In } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { OrderRequestNote } from '../../entities/order-request-note.entity';
import { User } from '../../entities/user.entity';
import {
  aiPausedNow,
  aiShouldAnswer,
  humanTookOver,
} from '../meta/instagram-ai-rules';
import { InstagramConversationsService } from '../meta/instagram-conversations.service';
import { CustomerBotRequestService } from '../telegram-bot/customer-bot-request.service';
import { TelegramChatService } from '../telegram-bot/telegram-chat.service';
import { TelegramChatMessage } from '../../entities/telegram-chat-message.entity';
import { joinKnownPeople } from './lead-merge';
import { OrderRequestsService } from './order-requests.service';
import { instagramAiActiveSql } from './request-inbox';

/**
 * «Murojaatlar» bitta ish joyi: hamma kanal BITTA ro'yxatda, ko'rinishlar
 * to'g'ri ajraladi, ENG UZOQ KUTGAN tepada, javob berilgani (AI ham)
 * «kutmoqda» emas, kanal filtri, AI holatining SQL aksi kod bilan bir xil,
 * ichki izoh va tez javoblar.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_request_inbox`,
};
const COMPANY = '55555555-5555-5555-5555-555555555555';
const IG = '178414000000009';

let ds: DataSource;
let service: OrderRequestsService;
let extras: InstagramConversationsService;
let op: User;
let mid = 0;

async function ensureTestDatabase(): Promise<void> {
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
}

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);
const repo = () => ds.getRepository(CustomerOrderRequest);

async function make(patch: Partial<CustomerOrderRequest>) {
  return repo().save(
    repo().create({
      companyId: COMPANY,
      source: 'telegram',
      status: 'pending',
      services: [],
      preferredWhen: 'agree',
      newCustomer: false,
      ...patch,
    }),
  );
}

async function instagram(
  igsid: string,
  msgs: { dir: 'in' | 'out'; ago: number; ai?: boolean; byOp?: boolean }[],
  patch: Partial<CustomerOrderRequest> = {},
) {
  const r = await make({
    source: 'instagram',
    instagramAccountId: IG,
    instagramSenderId: igsid,
    instagramUsername: igsid,
    ...patch,
  });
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

async function tg(
  chatId: string,
  direction: 'in' | 'out',
  ago: number,
  opts: {
    byAi?: boolean;
    requestId?: string;
    byOp?: boolean;
    text?: string;
  } = {},
) {
  await ds.query(
    `INSERT INTO telegram_chat_messages (company_id, chat_id, direction, text, sent_at, request_id, by_ai, sent_by_id)
     VALUES ($1, $2, $3, $4, now() - ($5 || ' minutes')::interval, $6, $7, $8)`,
    [
      COMPANY,
      chatId,
      direction,
      opts.text ?? (direction === 'in' ? 'Narxi qancha?' : 'Javob'),
      String(ago),
      opts.requestId ?? null,
      !!opts.byAi,
      opts.byOp ? op.id : null,
    ],
  );
}

const ids = (res: { items: { id: string }[] }) => res.items.map((i) => i.id);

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
      customerBotSettings: { ai: { enabled: true } } as never,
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
  const tenant = { requireCompanyId: () => COMPANY } as never;
  service = new OrderRequestsService(
    repo(),
    ds.getRepository(Company),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    ds.getRepository(User),
    ds.getRepository(NotificationReminder),
    tenant,
    { deliver: jest.fn() } as never,
    {} as never,
  );
  extras = new InstagramConversationsService(
    repo(),
    ds.getRepository(OrderRequestNote),
    ds.getRepository(Company),
    tenant,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  await ds.query('DELETE FROM instagram_messages');
  await ds.query('DELETE FROM customer_bot_ai_messages');
  await ds.query('DELETE FROM telegram_chat_messages');
  await ds.query('DELETE FROM order_request_notes');
  await ds.query('DELETE FROM customer_order_requests');
});

const list = (
  view: Parameters<OrderRequestsService['inbox']>[0]['view'],
  more = {},
) => service.inbox({ view, userId: op.id, ...more });

/** Hamma OCHIQ murojaatlar — besh holat birga (holatlar kesishmaydi). */
const OPEN_VIEWS = ['waiting', 'due', 'later', 'ai', 'working'] as const;
const openIds = async (more = {}) => {
  const byView = await Promise.all(OPEN_VIEWS.map((v) => list(v, more)));
  // Bitta ro'yxat (`active`) — o'sha beshtasi, sarlavhasi ham o'sha holat.
  const active = await list('active', more);
  expect(
    Object.fromEntries(active.items.map((i) => [i.id, i.inbox.group])),
  ).toEqual(
    Object.fromEntries(
      byView.flatMap((r, n) => ids(r).map((id) => [id, OPEN_VIEWS[n]])),
    ),
  );
  return byView.flatMap(ids);
};

describe('bitta ro‘yxat — hamma kanal', () => {
  it('«Javob kutmoqda»: har kanal o‘z qoidasi bilan, eng uzoq kutgan tepada', async () => {
    // Instagram: AI javob bergandan keyin mijoz yana yozdi (30 daq oldin).
    const ig = await instagram('a', [
      { dir: 'in', ago: 40 },
      { dir: 'out', ago: 35, ai: true },
      { dir: 'in', ago: 30 },
      { dir: 'in', ago: 5 },
    ]);
    // Instagram: AI javob berdi — kutmayapti.
    await instagram('b', [
      { dir: 'in', ago: 50 },
      { dir: 'out', ago: 49, ai: true },
    ]);
    // Bot so'rovi — hali hech kim gaplashmagan (20 daq).
    const bot = await make({ customerPhone: '+998901112233' });
    await ds.query(
      `UPDATE customer_order_requests SET created_at = now() - interval '20 minutes' WHERE id = $1`,
      [bot.id],
    );
    // Javobsiz qo'ng'iroq (45 daq) — eng uzoq kutgan.
    const missed = await make({
      source: 'missed_call',
      customerPhone: '+998901112244',
      lastMissedCallAt: minutesAgo(45),
    });
    // Bot so'rovi — operator gaplashgan: kutmaydi.
    await make({ customerPhone: '+998901112255', firstContactAt: new Date() });
    // Botdagi yozishma: AI javob bera olmadi (10 daq) — kutmoqda; javob bergani — yo'q.
    const failedChat = await make({ source: 'bot_chat', chatId: '701' });
    await tg('701', 'in', 10);
    await make({ source: 'bot_chat', chatId: '702' });
    await tg('702', 'in', 4);
    await tg('702', 'out', 3, { byAi: true });

    const res = await list('waiting');
    expect(ids(res)).toEqual([missed.id, ig.id, bot.id, failedChat.id]);
    const since = new Date(res.items[1].inbox.waitingSince!).getTime();
    expect(Math.round((Date.now() - since) / 60_000)).toBe(30);
    expect(res.slaMinutes).toBe(15);
    expect(res.counts.views.waiting).toBe(4);
    // Holatlar kesishmaydi — yig'indisi «Hammasi» doirasidagi ochiqlar.
    expect(Object.values(res.counts.views).reduce((a, b) => a + b, 0)).toBe(7);
    expect(res.counts.scopes.all).toBe(7);
    expect(res.counts.channels).toEqual({
      telegram: 4,
      instagram: 2,
      phone: 1,
    });
    // Oxirgi xabar — kanaldan.
    expect(res.items[1].inbox.lastMessage?.text).toBe('in 5');
    expect(res.items[3].inbox.lastMessage?.text).toBe('Narxi qancha?');
  });

  it('kanal filtri, «Menda», «Vaqti keldi», «AI gaplashyapti», yopilgan', async () => {
    const mine = await make({
      customerPhone: '+998901110001',
      ownerId: undefined,
    });
    await repo().update({ id: mine.id }, { ownerId: op.id });
    const due = await make({
      source: 'call',
      customerPhone: '+998901110002',
      callbackAt: minutesAgo(5),
      firstContactAt: minutesAgo(60),
    });
    await make({
      customerPhone: '+998901110003',
      callbackAt: new Date(Date.now() + 3_600_000),
    });
    const chat = await make({ source: 'bot_chat', chatId: '801' });
    // 1 daqiqa — AI hali yozmoqda (3 daqiqadan oshsa «Javob kutmoqda»).
    const igAi = await instagram('c', [{ dir: 'in', ago: 1 }]);
    const closed = await make({ status: 'declined' });

    expect(await openIds({ scope: 'mine' })).toEqual([mine.id]);
    expect(ids(await list('due'))).toEqual([due.id]);
    expect(ids(await list('ai')).sort()).toEqual([chat.id, igAi.id].sort());
    expect(ids(await list('closed'))).toEqual([closed.id]);
    expect(await openIds({ channel: 'phone' })).toEqual([due.id]);
    expect(await openIds({ channel: 'instagram' })).toEqual([igAi.id]);
    // Kanal chiplari soni — joriy ko'rinish ichida, kanal filtrisiz: har
    // chipdagi son o'sha chip bosilganda chiqadigan ro'yxat bilan teng.
    for (const view of OPEN_VIEWS) {
      const res = await list(view, { channel: 'phone' });
      for (const ch of ['telegram', 'instagram', 'phone'] as const) {
        expect(res.viewChannels[ch]).toBe(
          (await list(view, { channel: ch })).items.length,
        );
      }
      expect(res.viewChannels.total).toBe((await list(view)).items.length);
    }
  });

  it('AI operatorga o‘tkazgan suhbat — AI keyin yozgan bo‘lsa ham «Javob kutmoqda»; operator gaplashgach chiqadi', async () => {
    // Mijoz chegirma so'radi, AI «operator aniqlab beradi» deb javob berdi
    // (javob bor — xabar bo'yicha kutmaydi) va belgi qo'yildi 5 daqiqa oldin.
    const ig = await instagram(
      'h1',
      [
        { dir: 'in', ago: 6 },
        { dir: 'out', ago: 5, ai: true },
      ],
      { aiHandoffAt: minutesAgo(5), aiHandoffReason: 'operator' },
    );
    const bot = await make({
      source: 'bot_chat',
      chatId: '901',
      aiHandoffAt: minutesAgo(5),
      aiHandoffReason: 'operator',
    });
    await tg('901', 'in', 6, { requestId: bot.id });
    await tg('901', 'out', 5, { requestId: bot.id, byAi: true });
    const waiting = ids(await list('waiting'));
    expect(waiting).toEqual(expect.arrayContaining([ig.id, bot.id]));
    expect(ids(await list('ai'))).not.toContain(ig.id);

    // Operator qo'ng'iroq qilib gaplashdi (belgidan keyin) — kutish tugadi.
    await repo().update({ id: bot.id }, { firstContactAt: new Date() });
    expect(ids(await list('waiting'))).not.toContain(bot.id);
  });

  it('qidiruv — username va raqam bo‘yicha', async () => {
    await instagram('dilnoza_a', [{ dir: 'in', ago: 1 }]);
    await make({ customerPhone: '+998935221776', customerName: 'Jasur' });
    expect(
      (await Promise.all(OPEN_VIEWS.map((v) => list(v, { q: 'dilnoza' }))))
        .flatMap((r) => r.items)
        .map((i) => i.instagram?.username),
    ).toEqual(['dilnoza_a']);
    expect(await openIds({ q: '5221776' })).toHaveLength(1);
  });
});

describe('doira va holat — ikki o‘q', () => {
  it('holatlar kesishmaydi; doira sonlari; operator belgisi — o‘ziniki va mas’ulsiz', async () => {
    const other = await ds.getRepository(User).save(
      ds.getRepository(User).create({
        companyId: COMPANY,
        fullName: 'Vali',
        phone: '+998933339991',
        passwordHash: 'x',
        role: UserRole.OPERATOR,
      }),
    );
    try {
      // Meniki: javob kutmoqda (bot so'rovi, gaplashilmagan), keyinroq, ishlanmoqda.
      const myWait = await make({ customerPhone: '+998901117001' });
      await repo().update({ id: myWait.id }, { ownerId: op.id });
      await make({
        source: 'call',
        customerPhone: '+998901117002',
        ownerId: op.id,
        firstContactAt: minutesAgo(30),
        callbackAt: new Date(Date.now() + 3_600_000),
      });
      await make({
        source: 'call',
        customerPhone: '+998901117003',
        ownerId: op.id,
        firstContactAt: minutesAgo(30),
      });
      // Mas'ulsiz javob kutayotgan + boshqa xodimning vaqti kelgani.
      await make({ customerPhone: '+998901117004' });
      await make({
        source: 'call',
        customerPhone: '+998901117005',
        ownerId: other.id,
        firstContactAt: minutesAgo(90),
        callbackAt: minutesAgo(10),
      });

      const res = await list('waiting', {
        scope: 'mine',
        role: UserRole.OPERATOR,
      });
      expect(res.counts.scopes).toEqual({ mine: 3, unowned: 1, all: 5 });
      expect(res.counts.views).toEqual({
        waiting: 1,
        due: 0,
        later: 1,
        ai: 0,
        working: 1,
      });
      // Har ochiq murojaat AYNAN bitta holatda.
      const all = await openIds();
      expect(all).toHaveLength(5);
      expect(new Set(all).size).toBe(5);
      // Operator belgisi: o'zining javob kutayotgani (1) + mas'ulsiz kutayotgan (1).
      expect(res.counts.badge).toBe(2);
      expect(res.counts.start).toEqual({ scope: 'mine', view: 'waiting' });
      // Murojaati yo'q operator — hech kim olmagan mijozda ochiladi.
      expect(
        await service.inboxCountsForTenant(randomUUID(), UserRole.OPERATOR),
      ).toMatchObject({
        badge: 1,
        todo: { mine: 0, unowned: 1, all: 3 },
        start: { scope: 'unowned', view: 'waiting' },
      });
      // Hech kim olmagan qayta qo'ng'iroq ham operatorning ishi: belgi, tablar va
      // ro'yxat bitta songa keladi.
      const planned = await make({
        source: 'outreach',
        customerPhone: '+998901117006',
        callbackAt: minutesAgo(3),
      });
      const mine = await service.inboxCountsForTenant(op.id, UserRole.OPERATOR);
      expect(mine.todo).toEqual({ mine: 1, unowned: 2, all: 4 });
      expect(mine.badge).toBe(mine.todo.mine + mine.todo.unowned);
      expect(
        await service.inboxCountsForTenant(randomUUID(), UserRole.OPERATOR),
      ).toMatchObject({ start: { scope: 'unowned', view: 'waiting' } });
      await repo().delete({ id: planned.id });
      // Rahbar belgisi: butun korxona — kutayotgan 2 + vaqti kelgan 1.
      expect(
        (await service.inboxCountsForTenant(op.id, UserRole.COMPANY_ADMIN))
          .badge,
      ).toBe(3);
      // «Mas'ul» filtri boshqa doirada e'tiborsiz.
      expect((await openIds({ scope: 'mine', owner: other.id })).length).toBe(
        3,
      );
    } finally {
      await ds.query(
        `DELETE FROM customer_order_requests WHERE owner_id = $1`,
        [other.id],
      );
      await ds.getRepository(User).delete({ id: other.id });
    }
  });
});

describe('bitta ro‘yxat, holat — sarlavha', () => {
  it('ish tartibida: kutayotgan (eng eskisi), vaqti kelgan, ishlanayotgan, AI, keyinroq', async () => {
    const call = (n: number, patch: Partial<CustomerOrderRequest>) =>
      make({
        source: 'call',
        customerPhone: `+99890111800${n}`,
        firstContactAt: minutesAgo(200),
        ...patch,
      });
    const later = await call(1, {
      callbackAt: new Date(Date.now() + 3_600_000),
    });
    const working = await call(2, {});
    const due = await call(3, { callbackAt: minutesAgo(5) });
    const ai = await instagram('g-ai', [
      { dir: 'in', ago: 9 },
      { dir: 'out', ago: 8, ai: true },
    ]);
    const fresh = await instagram('g-new', [{ dir: 'in', ago: 20 }]);
    const oldest = await instagram('g-old', [{ dir: 'in', ago: 50 }]);
    await call(4, { status: 'declined' });

    const res = await list('active');
    expect(ids(res)).toEqual(
      [oldest, fresh, due, working, ai, later].map((r) => r.id),
    );
    expect(res.items.map((i) => i.inbox.group)).toEqual([
      'waiting',
      'waiting',
      'due',
      'working',
      'ai',
      'later',
    ]);
    expect(await openIds()).toHaveLength(6);
    expect(res.viewChannels).toMatchObject({
      total: 6,
      instagram: 3,
      phone: 3,
    });
    // «Yana ko'rsatish» — ro'yxat boshidan uzayadi, tartib o'zgarmaydi.
    const first = await list('active', { limit: 2 });
    expect(first.hasMore).toBe(true);
    expect(ids(first)).toEqual([oldest.id, fresh.id]);
    expect((await list('active', { limit: 6 })).hasMore).toBe(false);
  });
});

describe('«Jamoa» — mas‘ul bo‘yicha', () => {
  it('sonlar ro‘yxat qoidasi bilan; mas‘ul filtri; bo‘sh xodim ham ko‘rinadi', async () => {
    const other = await ds.getRepository(User).save(
      ds.getRepository(User).create({
        companyId: COMPANY,
        fullName: 'Operator Vali',
        phone: '+998933330012',
        passwordHash: 'x',
        role: UserRole.OPERATOR,
      }),
    );
    try {
      // Ali: biri 40 daqiqa kutmoqda, biri vaqti o'tgan qayta qo'ng'iroq.
      const a1 = await make({ customerPhone: '+998901120001' });
      await ds.query(
        `UPDATE customer_order_requests SET created_at = now() - interval '40 minutes' WHERE id = $1`,
        [a1.id],
      );
      const a2 = await make({
        source: 'call',
        customerPhone: '+998901120002',
        callbackAt: minutesAgo(5),
        firstContactAt: minutesAgo(60),
      });
      await repo().update({ id: In([a1.id, a2.id]) }, { ownerId: op.id });
      // Mas'ulsiz: 10 daqiqa kutmoqda. Yopilgani sanalmaydi.
      const free = await make({ customerPhone: '+998901120003' });
      await ds.query(
        `UPDATE customer_order_requests SET created_at = now() - interval '10 minutes' WHERE id = $1`,
        [free.id],
      );
      const closed = await make({ status: 'declined' });
      await repo().update({ id: closed.id }, { ownerId: op.id });

      const team = await service.inboxTeam();
      expect(team.unassigned).toMatchObject({
        open: 1,
        waiting: 1,
        dueOverdue: 0,
      });
      const ali = team.members.find((m) => m.owner.id === op.id)!;
      expect(ali).toMatchObject({ open: 2, waiting: 1, dueOverdue: 1 });
      // «Umumiy» gapida kim kutayotgani aytiladi: eng uzoq kutgani birinchi.
      expect(ali.leads.map((l) => [l.id, l.kind])).toEqual([
        [a1.id, 'waiting'],
        [a2.id, 'due'],
      ]);
      expect(ali.owner).toMatchObject({ online: false });
      // Va'da vaqti o'tgan, lekin mijoz keyin yozgan: bitta ish, ikki marta sanalmaydi.
      await ds.query(
        `INSERT INTO telegram_chat_messages (company_id, chat_id, request_id, direction, text, by_ai, sent_at)
         VALUES ($1, 'team-chat', $2, 'in', 'Qachon kelasiz?', false, now() - interval '2 minutes')`,
        [COMPANY, a2.id],
      );
      const again = (await service.inboxTeam()).members.find(
        (m) => m.owner.id === op.id,
      )!;
      expect(again).toMatchObject({ waiting: 2, dueOverdue: 0 });
      const total = await service.inboxCountsForTenant(
        op.id,
        UserRole.COMPANY_ADMIN,
      );
      expect(total.todo.mine).toBe(again.leads.length);
      // «Bosqichlar» kartasi ham shu kutishni ko'rsatadi.
      const card = (await service.board(7)).columns
        .flatMap((col) => col.items)
        .find((i) => i.id === a1.id)!;
      expect(card.waitingSince).toBe(ali.oldestWaitingSince);
      await ds.query(
        `DELETE FROM telegram_chat_messages WHERE chat_id = 'team-chat'`,
      );
      expect(new Date(ali.oldestWaitingSince!).getTime()).toBeLessThan(
        minutesAgo(35).getTime(),
      );
      // Murojaati yo'q xodim — nol bilan, ro'yxat oxirida.
      const vali = team.members.find((m) => m.owner.id === other.id)!;
      expect(vali).toMatchObject({
        open: 0,
        waiting: 0,
        oldestWaitingSince: null,
      });
      expect(team.members.indexOf(ali)).toBeLessThan(
        team.members.indexOf(vali),
      );
      // Kutayotganlar soni «Javob kutmoqda» ko'rinishi bilan bir xil.
      expect((await list('waiting')).items).toHaveLength(
        team.unassigned.waiting +
          team.members.reduce((n, m) => n + m.waiting, 0),
      );

      expect(await openIds({ owner: 'none' })).toEqual([free.id]);
      expect((await openIds({ owner: op.id })).sort()).toEqual(
        [a1.id, a2.id].sort(),
      );
    } finally {
      await ds.getRepository(User).delete({ id: other.id });
    }
  });
});

describe('Instagram AI holati — SQL = kod', () => {
  it('har xil holatlar', async () => {
    const resumed = minutesAgo(20);
    const cases = await Promise.all([
      instagram('p1', [{ dir: 'in', ago: 5 }]),
      instagram('p2', [
        { dir: 'in', ago: 9 },
        { dir: 'out', ago: 8, byOp: true },
      ]),
      instagram(
        'p3',
        [
          { dir: 'out', ago: 30, byOp: true },
          { dir: 'in', ago: 5 },
        ],
        {
          aiResumedAt: resumed,
        },
      ),
      instagram('p4', [{ dir: 'in', ago: 5 }], { aiPausedAt: minutesAgo(2) }),
      instagram('p5', [{ dir: 'in', ago: 5 }], {
        aiPausedAt: minutesAgo(30),
        aiResumedAt: resumed,
      }),
      instagram('p6', [{ dir: 'in', ago: 5 }], { status: 'converted' }),
      // Odam murojaatni oldi (qo'ng'iroqda «Keyinroq», «Olish») — AI jim;
      // «AI'ga qaytarish» undan keyin — yana AI.
      instagram('p7', [{ dir: 'in', ago: 5 }], {
        firstContactAt: minutesAgo(20),
        handledAt: minutesAgo(20),
        callbackAt: minutesAgo(-60),
      }),
      instagram('p8', [{ dir: 'in', ago: 5 }], { ownerAt: minutesAgo(10) }),
      instagram('p9', [{ dir: 'in', ago: 5 }], {
        ownerAt: minutesAgo(30),
        aiResumedAt: resumed,
      }),
    ]);
    const rows: { id: string; active: boolean }[] = await ds.query(
      `SELECT r.id, ${instagramAiActiveSql('r', 'co')} AS active
         FROM customer_order_requests r JOIN companies co ON co.id = r.company_id`,
    );
    for (const r of cases) {
      const humanReplied =
        (
          await ds.query(
            `SELECT 1 FROM instagram_messages WHERE request_id = $1 AND direction = 'out'
                AND NOT by_ai AND ($2::timestamptz IS NULL OR sent_at > $2)`,
            [r.id, r.aiResumedAt ?? null],
          )
        ).length > 0;
      const expected = aiShouldAnswer({
        enabled: true,
        requestOpen: r.status === 'pending',
        humanReplied: humanReplied || humanTookOver(r),
        paused: aiPausedNow(r.aiPausedAt ?? null, r.aiResumedAt ?? null),
      });
      expect(rows.find((x) => x.id === r.id)?.active).toBe(expected);
    }
    expect(rows.filter((x) => x.active)).toHaveLength(4);
    expect(rows.find((x) => x.id === cases[6].id)?.active).toBe(false);
    expect(rows.find((x) => x.id === cases[7].id)?.active).toBe(false);
    expect(rows.find((x) => x.id === cases[8].id)?.active).toBe(true);
  });
});

describe('ichki izoh va tez javoblar', () => {
  it('izoh muallif bilan yoziladi, xabarlar jadvaliga tushmaydi', async () => {
    const r = await instagram('n1', [{ dir: 'in', ago: 3 }]);
    const notes = await extras.addNote(r.id, '  10% berishimiz mumkin ', op.id);
    expect(notes[0]).toMatchObject({
      text: '10% berishimiz mumkin',
      author: { fullName: 'Operator Ali' },
    });
    expect(
      await ds
        .getRepository(InstagramMessage)
        .count({ where: { requestId: r.id } }),
    ).toBe(1);
    await expect(extras.addNote(r.id, '   ', op.id)).rejects.toThrow();
  });

  it('tez javoblar tozalanib saqlanadi', async () => {
    const saved = await extras.saveQuickReplies([
      { title: 'Narx', text: '1 m² — 15 000 so‘m' },
      { title: '', text: 'bo‘sh nom' },
      { title: 'Manzil', text: '' },
    ]);
    expect(saved.map((q) => q.title)).toEqual(['Narx']);
    expect(await extras.quickReplies()).toEqual(saved);
  });
});

describe('Telegram AI suhbati — murojaat', () => {
  const bot = () =>
    new CustomerBotRequestService(
      ds,
      repo(),
      { deliver: jest.fn() } as never,
      {
        byRole: jest.fn().mockResolvedValue([]),
        byRoles: jest.fn().mockResolvedValue([]),
      } as never,
      new PromotionsService(),
      { record: jest.fn() } as never,
    );

  it('yozgan odam — bitta murojaat, takror yozsa yangisi ochilmaydi', async () => {
    await bot().ensureChatRequest({
      companyId: COMPANY,
      chatId: '901',
      customer: null,
    });
    await bot().ensureChatRequest({
      companyId: COMPANY,
      chatId: '901',
      customer: null,
    });
    const rows = await repo().find({
      where: { companyId: COMPANY, chatId: '901' },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe('bot_chat');
    expect(ids(await list('ai'))).toEqual([rows[0].id]);
  });

  it('keyin so‘rov yuborsa — o‘sha murojaat to‘ldiriladi', async () => {
    await bot().ensureChatRequest({
      companyId: COMPANY,
      chatId: '902',
      customer: null,
    });
    const before = await repo().findOneOrFail({
      where: { companyId: COMPANY, chatId: '902' },
    });
    const res = await bot().submit({
      companyId: COMPANY,
      chatId: '902',
      customerId: null,
      via: 'bot',
      phone: '+998901234500',
      fullName: 'Sardor',
      telegramUsername: null,
      fulfillmentMode: null,
      services: [{ id: 's1', name: 'Gilam' }],
      location: null,
      addressText: null,
      when: 'tomorrow',
      comment: null,
    });
    expect(res.ok).toBe(true);
    const rows = await repo().find({
      where: { companyId: COMPANY, chatId: '902' },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(before.id);
    expect(rows[0].source).toBe('telegram');
    expect(rows[0].services).toEqual([{ id: 's1', name: 'Gilam' }]);
    expect(rows[0].customerPhone).toBe('+998901234500');
    // Qayerda to'ldirilgani va yuborilgan payt saqlanadi (suhbat boshi emas).
    expect(rows[0].via).toBe('bot');
    expect(rows[0].submittedAt).not.toBeNull();
    expect(rows[0].submittedAt!.getTime()).toBeGreaterThanOrEqual(
      new Date(rows[0].createdAt).getTime(),
    );
  });

  it('mijozda ochiq murojaat bo‘lsa — AI suhbati yangisini ochmaydi', async () => {
    const person = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Eski',
        phoneNumber: '+998901234599',
      }),
    );
    const open = await make({ source: 'missed_call', customerId: person.id });
    await bot().ensureChatRequest({
      companyId: COMPANY,
      chatId: '903',
      customer: person,
    });
    const rows = await repo().find({
      where: { companyId: COMPANY, customerId: person.id },
    });
    expect(rows.map((r) => r.id)).toEqual([open.id]);
    expect(rows[0].chatId).toBe('903');
  });
});

describe('Telegram yozishmasi — operator javobi va AI', () => {
  const chat = () =>
    new TelegramChatService(
      ds.getRepository(TelegramChatMessage),
      repo(),
      ds.getRepository(Company),
      ds.getRepository(NotificationReminder),
      { requireCompanyId: () => COMPANY } as never,
      new CustomerBotRequestService(
        ds,
        repo(),
        { deliver: jest.fn() } as never,
        {
          byRole: jest.fn().mockResolvedValue([]),
          byRoles: jest.fn().mockResolvedValue([]),
        } as never,
        new PromotionsService(),
        { record: jest.fn() } as never,
      ),
      { deliver: jest.fn() } as never,
      {
        byRole: jest.fn().mockResolvedValue([op.id]),
        byRoles: jest.fn().mockResolvedValue([]),
      } as never,
    );

  it('mijoz yozsa — murojaat va xabar; operator javob bergach AI jim, qaytarilsa yana AI', async () => {
    await ds
      .getRepository(Company)
      .update(
        { id: COMPANY },
        { telegramBotToken: '123:abc', telegramBotUsername: 'demo_bot' },
      );
    const greet = await chat().inbound({
      companyId: COMPANY,
      chatId: '950',
      text: 'Salom',
      customer: null,
    });
    // Xabarning o'zi murojaat OCHMAYDI (2026-11-22) — AI javobidan keyin,
    // sotuv qiziqishi yoki odam kerak bo'lsa (`ensureLead`).
    expect(greet.requestId).toBeNull();
    expect(ids(await list('ai'))).toEqual([]);
    const leadId = await chat().ensureLead({
      companyId: COMPANY,
      chatId: '950',
      customer: null,
    });
    // Murojaatsiz yozishma unga biriktiriladi.
    const attached = await ds.query(
      `SELECT request_id FROM telegram_chat_messages WHERE chat_id = '950'`,
    );
    expect(attached.map((m: { request_id: string }) => m.request_id)).toEqual([
      leadId,
    ]);
    const first = { requestId: leadId, operatorHandles: false };
    expect(first.requestId).toBeTruthy();
    expect(ids(await list('ai'))).toEqual([first.requestId]);
    // AI javob berayotgan suhbat «Javob kutmoqda» da emas (holatlar kesishmaydi).
    expect(ids(await list('waiting'))).toEqual([]);

    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );
    const thread = await chat().reply(
      first.requestId!,
      'Assalomu alaykum!',
      op.id,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(thread.aiActive).toBe(false);
    expect(thread.messages.map((m) => m.direction)).toEqual(['in', 'out']);
    // Javob berildi — kutmayapti; mas'ul — yozgan operator.
    expect(ids(await list('waiting'))).toEqual([]);
    expect(await openIds({ scope: 'mine' })).toEqual([first.requestId]);

    const again = await chat().inbound({
      companyId: COMPANY,
      chatId: '950',
      text: 'Rahmat',
      customer: null,
    });
    expect(again.operatorHandles).toBe(true);
    expect(ids(await list('waiting'))).toEqual([first.requestId]);

    const resumed = await chat().setAiMode(first.requestId!, true);
    expect(resumed.aiActive).toBe(true);
    fetchMock.mockRestore();
  });

  it('bot botni to‘xtatgan mijozga — tushunarli xato', async () => {
    await ds
      .getRepository(Company)
      .update(
        { id: COMPANY },
        { telegramBotToken: '123:abc', telegramBotUsername: 'demo_bot' },
      );
    await chat().inbound({
      companyId: COMPANY,
      chatId: '951',
      text: 'Salom',
      customer: null,
    });
    const r = {
      requestId: await chat().ensureLead({
        companyId: COMPANY,
        chatId: '951',
        customer: null,
      }),
    };
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          description: 'Forbidden: bot was blocked by the user',
        }),
        {
          status: 403,
        },
      ),
    );
    await expect(chat().reply(r.requestId!, 'Salom', op.id)).rejects.toThrow(
      /to‘xtatgan/,
    );
    fetchMock.mockRestore();
  });
});

describe('murojaatga eslatma', () => {
  const auth = () =>
    ({ userId: op.id, role: op.role, companyId: COMPANY }) as never;

  it('qo‘yiladi, ro‘yxatda muallif bilan, o‘tgan vaqt va 30 kundan uzoq rad', async () => {
    const r = await make({ customerPhone: '+998901119900' });
    const due = new Date(Date.now() + 3_600_000).toISOString();
    const list1 = await service.addReminder(
      r.id,
      { text: 'Rasm yuborish', dueAt: due },
      auth(),
    );
    expect(list1).toHaveLength(1);
    expect(list1[0]).toMatchObject({
      text: 'Rasm yuborish',
      author: { fullName: 'Operator Ali' },
    });
    await expect(
      service.addReminder(
        r.id,
        { text: 'x', dueAt: new Date(Date.now() - 60_000).toISOString() },
        auth(),
      ),
    ).rejects.toThrow();
    await expect(
      service.addReminder(
        r.id,
        {
          text: 'x',
          dueAt: new Date(Date.now() + 40 * 86_400_000).toISOString(),
        },
        auth(),
      ),
    ).rejects.toThrow();
    const after = await service.cancelReminder(r.id, list1[0].id, auth());
    expect(after).toHaveLength(0);
  });
});

describe('avtomatik taqsimlash', () => {
  it('odam kutayotgani ishdagi, eng kam yuklangan operatorga; AI suhbati va ishda yo‘q operator — yo‘q', async () => {
    const users = ds.getRepository(User);
    const second = await users.save(
      users.create({
        companyId: COMPANY,
        fullName: 'Operator Vali',
        phone: '+998933330012',
        passwordHash: 'x',
        role: UserRole.OPERATOR,
      }),
    );
    const away = await users.save(
      users.create({
        companyId: COMPANY,
        fullName: 'Operator Uyda',
        phone: '+998933330013',
        passwordHash: 'x',
        role: UserRole.OPERATOR,
      }),
    );
    await users.update({ id: op.id }, { lastSeenAt: new Date() });
    await users.update({ id: second.id }, { lastSeenAt: new Date() });
    await users.update({ id: away.id }, { lastSeenAt: minutesAgo(120) });
    // Ali'da allaqachon bitta ochiq murojaat bor.
    await make({ customerPhone: '+998901118800', ownerId: op.id });
    const a = await make({ customerPhone: '+998901118801' });
    const b = await make({ customerPhone: '+998901118802' });
    const aiChat = await make({ source: 'bot_chat', chatId: '990' }); // AI gaplashyapti
    const done = await make({
      customerPhone: '+998901118803',
      firstContactAt: new Date(),
    }); // kutmaydi

    const n = await service.autoAssign(COMPANY);
    expect(n).toBe(2);
    const owners = Object.fromEntries(
      (await repo().find({ where: { companyId: COMPANY } })).map((r) => [
        r.id,
        r.ownerId,
      ]),
    );
    // Vali bo'sh edi — birinchisi unga, keyin teng bo'lib qoladi.
    expect([owners[a.id], owners[b.id]].sort()).toEqual(
      [op.id, second.id].sort(),
    );
    expect(owners[aiChat.id]).toBeNull();
    expect(owners[done.id]).toBeNull();
    expect(Object.values(owners)).not.toContain(away.id);
    await users.delete({ id: second.id });
    await users.delete({ id: away.id });
  });
});

describe('bitta odam — bitta murojaat (birlashtirish)', () => {
  const auth = () =>
    ({ userId: op.id, role: op.role, companyId: COMPANY }) as never;

  it('Instagram va Telegram murojaati birlashadi: yozishma, izoh, maydonlar ko‘chadi', async () => {
    const person = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Dilnoza',
        phoneNumber: '+998901117700',
      }),
    );
    const telegram = await make({
      source: 'bot_chat',
      chatId: '7700',
      customerId: person.id,
      addressText: 'Yunusobod 4',
    });
    await tg('7700', 'in', 30, { requestId: telegram.id });
    const ig = await instagram('ig-dilnoza', [{ dir: 'in', ago: 10 }], {
      customerId: person.id,
      comment: 'Ikkita gilam',
      missedCalls: 1,
    });
    await extras.addNote(ig.id, 'Rasm so‘radi', op.id);

    // Ikkalasi ham bir-birini «boshqa ochiq murojaat» deb ko'radi.
    expect((await service.duplicates(telegram.id)).map((d) => d.id)).toEqual([
      ig.id,
    ]);

    const merged = await service.merge(telegram.id, ig.id, auth());
    expect(merged.instagram).not.toBeNull();
    expect(merged.chatId).toBe('7700');
    expect(merged.addressText).toBe('Yunusobod 4');
    expect(merged.comment).toBe('Ikkita gilam');
    expect(merged.missedCalls).toBe(1);

    const other = await repo().findOneByOrFail({ id: ig.id });
    expect(other.status).toBe('merged');
    expect(other.mergedIntoId).toBe(telegram.id);
    const moved = await ds.query(
      `SELECT (SELECT COUNT(*) FROM instagram_messages WHERE request_id = $1)::int AS ig,
              (SELECT COUNT(*) FROM order_request_notes WHERE request_id = $1)::int AS notes`,
      [telegram.id],
    );
    // Izoh: operator yozgani + birlashtirish izi.
    expect(moved[0]).toEqual({ ig: 1, notes: 2 });
    expect(await service.duplicates(telegram.id)).toEqual([]);
    // Birlashgan murojaat ro'yxatlarda yo'q (yopilgan ham emas — ochiq ko'rinishlarda).
    expect(await openIds()).toEqual([telegram.id]);
  });

  it('mijoz tanlagan tezkor birlashganda saqlanadi, joyida yuvishda — yo‘q', async () => {
    const people = ds.getRepository(Customer);
    const c = await people.save(
      people.create({
        companyId: COMPANY,
        fullName: 'T',
        phoneNumber: '+998901117703',
      }),
    );
    // Mijoz formada tanlagani ustun; tur va yuvish joyi doim bir juft.
    const merged = async (
      call: Partial<CustomerOrderRequest>,
      app: Partial<CustomerOrderRequest>,
    ) => {
      const target = await make({ customerId: c.id, source: 'call', ...call });
      const form = await make({ customerId: c.id, ...app });
      const r = await service.merge(target.id, form.id, auth());
      return [r.fulfillmentMode, r.orderType];
    };
    const express = { fulfillmentMode: 'workshop', orderType: 'express' };
    expect(await merged({}, express)).toEqual(['workshop', 'express']);
    expect(await merged({ fulfillmentMode: 'on_site' }, express)).toEqual([
      'workshop',
      'express',
    ]);
    expect(await merged(express, { fulfillmentMode: 'on_site' })).toEqual([
      'on_site',
      null,
    ]);
  });

  it('boshqa odam yoki ikki xil Telegram akkaunt — rad', async () => {
    const people = ds.getRepository(Customer);
    const a = await people.save(
      people.create({
        companyId: COMPANY,
        fullName: 'A',
        phoneNumber: '+998901117701',
      }),
    );
    const b = await people.save(
      people.create({
        companyId: COMPANY,
        fullName: 'B',
        phoneNumber: '+998901117702',
      }),
    );
    const r1 = await make({ customerId: a.id, chatId: '1' });
    const r2 = await make({ customerId: b.id });
    const r3 = await make({ customerId: a.id, chatId: '2' });
    await expect(service.merge(r1.id, r2.id, auth())).rejects.toThrow(
      'bitta odam',
    );
    await expect(service.merge(r1.id, r3.id, auth())).rejects.toThrow(
      'Telegram',
    );
    expect((await repo().findOneByOrFail({ id: r3.id })).status).toBe(
      'pending',
    );
  });
});

describe('bitta odam — ikki joydan yozadi', () => {
  const chat = () =>
    new TelegramChatService(
      ds.getRepository(TelegramChatMessage),
      repo(),
      ds.getRepository(Company),
      ds.getRepository(NotificationReminder),
      { requireCompanyId: () => COMPANY } as never,
      new CustomerBotRequestService(
        ds,
        repo(),
        { deliver: jest.fn() } as never,
        {
          byRole: jest.fn().mockResolvedValue([]),
          byRoles: jest.fn().mockResolvedValue([]),
        } as never,
        new PromotionsService(),
        { record: jest.fn() } as never,
      ),
      { deliver: jest.fn() } as never,
      {
        byRole: jest.fn().mockResolvedValue([op.id]),
        byRoles: jest.fn().mockResolvedValue([]),
      } as never,
    );

  let n = 0;
  const person = (p: Partial<Customer> = {}) =>
    ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Dilnoza',
        phoneNumber: `+99890111${8100 + ++n}`,
        ...p,
      }),
    );

  it('brauzerdagi Kabinet suhbati ochiq, Telegramdan yozdi — xabar yo‘qolmaydi', async () => {
    const c = await person({ telegramChatId: 'tg-1' });
    const lead = await make({
      source: 'bot_chat',
      chatId: `kabinet:${c.id}`,
      customerId: c.id,
    });
    await tg(`kabinet:${c.id}`, 'in', 30, {
      requestId: lead.id,
      text: 'Kabinetdan',
    });
    const res = await chat().inbound({
      companyId: COMPANY,
      chatId: 'tg-1',
      text: 'Telegramdan',
      customer: c,
    });
    expect(res.requestId).toBe(lead.id);
    // Operator endi Telegram'ga javob yoza oladi, ikkala yozishma ko'rinadi.
    const row = await repo().findOneByOrFail({ id: lead.id });
    expect(row.chatId).toBe('tg-1');
    const thread = await chat().thread(lead.id);
    expect(thread.messages.map((m) => m.text)).toEqual([
      'Kabinetdan',
      'Telegramdan',
    ]);
    // Keyin yana Kabinetdan yozsa ham — o'sha murojaat, chat almashmaydi.
    const back = await chat().inbound({
      companyId: COMPANY,
      chatId: `kabinet:${c.id}`,
      text: 'Yana Kabinetdan',
      customer: c,
    });
    expect(back.requestId).toBe(lead.id);
    expect((await repo().findOneByOrFail({ id: lead.id })).chatId).toBe('tg-1');
  });

  it('telefon murojaati ochiq, Telegramdan yozdi — «Javob kutmoqda» da ko‘rinadi', async () => {
    const c = await person({ telegramChatId: 'tg-2' });
    const lead = await make({
      source: 'call',
      customerId: c.id,
      ownerId: op.id,
      firstContactAt: minutesAgo(60),
    });
    expect(ids(await list('waiting'))).toEqual([]);
    const res = await chat().inbound({
      companyId: COMPANY,
      chatId: 'tg-2',
      text: 'Qachon kelasizlar?',
      customer: c,
    });
    // Suhbatni odam olgan — AI aralashmaydi.
    expect(res).toEqual({ requestId: lead.id, operatorHandles: true });
    expect(ids(await list('waiting'))).toEqual([lead.id]);
  });

  it('begona chat hech kimning murojaatiga tushmaydi', async () => {
    const c = await person();
    await make({ source: 'call', customerId: c.id });
    const res = await chat().inbound({
      companyId: COMPANY,
      chatId: 'tg-begona',
      text: 'Salom',
      customer: null,
    });
    expect(res.requestId).toBeNull();
  });

  it('operator javobi — ismi bilan; mijozga imzo ketadi, bazada o‘z matni', async () => {
    const lead = await make({ source: 'bot_chat', chatId: 'tg-3' });
    await tg('tg-3', 'in', 5, {
      requestId: lead.id,
      text: 'Gilam yuvasizlarmi?',
    });
    await ds
      .getRepository(Company)
      .update(
        { id: COMPANY },
        { telegramBotToken: '1:x', telegramBotUsername: 'sinov_bot' },
      );
    const sent = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true } as Response);
    try {
      const thread = await chat().reply(lead.id, 'Ha, yuvamiz', op.id);
      const body = JSON.parse(sent.mock.calls[0][1]!.body as string);
      expect(body.text).toBe('Operator Ali, operator:\nHa, yuvamiz');
      expect(body.entities[0]).toEqual({ type: 'bold', offset: 0, length: 23 });
      const last = thread.messages[thread.messages.length - 1];
      expect(last.text).toBe('Ha, yuvamiz');
      expect(last.sentBy).toMatchObject({
        id: op.id,
        fullName: 'Operator Ali',
      });
      // Ro'yxatda ham kim yozgani — hamkasbining javobi «Siz» bo'lib chiqmasin.
      const inRow = (await list('working')).items.find((i) => i.id === lead.id);
      expect(inRow?.inbox.lastMessage?.by).toEqual({
        id: op.id,
        fullName: 'Operator Ali',
      });

      await ds
        .getRepository(Company)
        .update(
          { id: COMPANY },
          {
            customerBotSettings: {
              ai: { enabled: true },
              staffName: false,
            } as never,
          },
        );
      await chat().reply(lead.id, 'Yana', op.id);
      expect(JSON.parse(sent.mock.calls[1][1]!.body as string)).toEqual({
        chat_id: 'tg-3',
        text: 'Yana',
      });
    } finally {
      sent.mockRestore();
      await ds.getRepository(Company).update(
        { id: COMPANY },
        {
          telegramBotToken: null,
          telegramBotUsername: null,
          customerBotSettings: { ai: { enabled: true } } as never,
        },
      );
    }
  });

  it('so‘rovdagi boshqa manzil kartani buzmaydi, so‘rovda qoladi', async () => {
    const c = await person({
      address: 'Sergeli 7, 45-uy',
      locationLat: '41.2205000',
      locationLng: '69.2230000',
    });
    const bot = new CustomerBotRequestService(
      ds,
      repo(),
      { deliver: jest.fn() } as never,
      {
        forLead: jest.fn().mockResolvedValue({ doers: [], watchers: [] }),
      } as never,
      new PromotionsService(),
      { record: jest.fn() } as never,
    );
    const res = await bot.submit({
      companyId: COMPANY,
      chatId: null,
      customerId: c.id,
      phone: c.phoneNumber,
      fullName: c.fullName,
      telegramUsername: null,
      fulfillmentMode: null,
      services: [],
      location: { lat: 41.365, lng: 69.289 },
      addressText: 'Yunusobod 4, 12-uy',
      when: 'tomorrow',
      comment: null,
      via: 'app',
    });
    expect(res.ok).toBe(true);
    const card = await ds.getRepository(Customer).findOneByOrFail({ id: c.id });
    expect([card.address, Number(card.locationLat)]).toEqual([
      'Sergeli 7, 45-uy',
      41.2205,
    ]);
    const row = await repo().findOneByOrFail({ customerId: c.id });
    expect([row.addressText, Number(row.locationLat)]).toEqual([
      'Yunusobod 4, 12-uy',
      41.365,
    ]);
  });
});

describe('bitta odam — bitta murojaat (o‘zi birlashadi)', () => {
  const chat = () =>
    new TelegramChatService(
      ds.getRepository(TelegramChatMessage),
      repo(),
      ds.getRepository(Company),
      ds.getRepository(NotificationReminder),
      { requireCompanyId: () => COMPANY } as never,
      new CustomerBotRequestService(
        ds,
        repo(),
        { deliver: jest.fn() } as never,
        {
          byRole: jest.fn().mockResolvedValue([]),
          byRoles: jest.fn().mockResolvedValue([]),
        } as never,
        new PromotionsService(),
        { record: jest.fn() } as never,
      ),
      { deliver: jest.fn() } as never,
      {
        byRole: jest.fn().mockResolvedValue([op.id]),
        byRoles: jest.fn().mockResolvedValue([]),
      } as never,
    );

  const bot = () =>
    new CustomerBotRequestService(
      ds,
      repo(),
      { deliver: jest.fn() } as never,
      {
        forLead: jest.fn().mockResolvedValue({ doers: [], watchers: [] }),
      } as never,
      new PromotionsService(),
      { record: jest.fn() } as never,
    );
  let n = 0;
  const person = (p: Partial<Customer> = {}) =>
    ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: COMPANY,
        fullName: 'Malika',
        phoneNumber: `+99890222${8100 + ++n}`,
        ...p,
      }),
    );
  const submit = (c: Customer, chatId: string | null, more = {}) =>
    bot().submit({
      companyId: COMPANY,
      chatId,
      customerId: c.id,
      phone: c.phoneNumber,
      fullName: c.fullName,
      telegramUsername: null,
      fulfillmentMode: null,
      services: [{ id: 's1', name: 'Gilam', count: 3 }],
      location: { lat: 41.36, lng: 69.28 },
      addressText: 'Yunusobod 4',
      when: 'tomorrow',
      comment: null,
      via: 'app',
      ...more,
    });
  const openOf = (c: Customer) =>
    repo().find({ where: { customerId: c.id, status: 'pending' } });
  const get = (id: string) => repo().findOneByOrFail({ id });

  it('«Ha, shu odam» — Telegram murojaati shu yerga keladi, mas’ul qoladi', async () => {
    const c = await person({ telegramChatId: 'j-1' });
    const old = await make({
      source: 'bot_chat',
      chatId: 'j-1',
      customerId: c.id,
      ownerId: op.id,
    });
    const ig = await instagram('j-ig1', [{ dir: 'in', ago: 3 }]);
    await service.attachPhoneFor(COMPANY, ig.id, c.phoneNumber, {
      checkMatch: true,
    });
    // Tasdiqsiz tizim ham birlashtirmaydi: raqam birovniki bo'lishi mumkin.
    await joinKnownPeople(ds.manager);
    expect(await openOf(c)).toHaveLength(2);
    await service.confirmMatch(ig.id, true, op.id);
    const [row, ...rest] = await openOf(c);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({
      id: ig.id,
      chatId: 'j-1',
      instagramSenderId: 'j-ig1',
      ownerId: op.id,
    });
    expect(await get(old.id)).toMatchObject({
      status: 'merged',
      mergedIntoId: ig.id,
    });
    // Qaysi kanalda javob kutilyapti — ekran o'sha tabni ochadi.
    await tg('j-1', 'in', 9, { requestId: ig.id });
    let view = await service.findOne(ig.id);
    expect(view.channelWaiting?.telegram).not.toBeNull();
    expect(view.channelWaiting?.instagram).not.toBeNull();
    await tg('j-1', 'out', 1, { requestId: ig.id, byOp: true });
    view = await service.findOne(ig.id);
    expect(view.channelWaiting?.telegram).toBeNull();
  });

  it('Instagram’da ochiq, ilovadan so‘rov yubordi — o‘sha to‘ldiriladi va yana «Javob kutmoqda»', async () => {
    const c = await person({ telegramChatId: 'j-2' });
    const ig = await instagram(
      'j-ig2',
      [
        { dir: 'in', ago: 50 },
        { dir: 'out', ago: 40, byOp: true },
      ],
      {
        customerId: c.id,
        ownerId: op.id,
        firstContactAt: minutesAgo(40),
        attempts: 2,
      },
    );
    expect(ids(await list('waiting'))).toEqual([]);
    expect(await submit(c, 'j-2')).toMatchObject({
      ok: true,
      requestId: ig.id,
    });
    const [row, ...rest] = await openOf(c);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({
      source: 'telegram',
      via: 'app',
      ownerId: op.id,
      attempts: 0,
      instagramSenderId: 'j-ig2',
      chatId: 'j-2',
      addressText: 'Yunusobod 4',
    });
    expect(ids(await list('waiting'))).toEqual([ig.id]);
    // Operator javob yozdi — kutish tugadi.
    await tg('j-2', 'out', -1, { requestId: ig.id, byOp: true });
    expect(ids(await list('waiting'))).toEqual([]);
  });

  it('tasdiqlanmagan «Shu odammi?» murojaati so‘rov bilan to‘ldirilmaydi', async () => {
    const c = await person({ telegramChatId: 'j-3' });
    const ig = await instagram('j-ig3', [{ dir: 'in', ago: 3 }], {
      customerId: c.id,
      customerMatchCheck: true,
    });
    const res = await submit(c, 'j-3');
    expect(res).toMatchObject({ ok: true });
    expect((res as { requestId: string }).requestId).not.toBe(ig.id);
  });

  it('birlashganda mijoz formasi ustun: joy butun, promokod va soni yo‘qolmaydi', async () => {
    const c = await person();
    const ig = await instagram('j-ig4', [{ dir: 'in', ago: 3 }], {
      customerId: c.id,
      services: [{ id: 's1', name: 'Gilam' }],
      addressText: 'Sergeli',
      comment: 'Dog‘i bor',
    });
    const app = await make({
      source: 'telegram',
      via: 'app',
      customerId: c.id,
      submittedAt: minutesAgo(1),
      services: [{ id: 's1', name: 'Gilam', count: 3 }],
      addressText: 'Yunusobod',
      locationLat: '41.36',
      locationLng: '69.28',
      promoCode: 'BAHOR',
      comment: 'Kechqurun',
    });
    await service.merge(ig.id, app.id, { userId: op.id } as never);
    const row = await get(ig.id);
    expect(row).toMatchObject({
      source: 'telegram',
      addressText: 'Yunusobod',
      promoCode: 'BAHOR',
      comment: 'Dog‘i bor\nKechqurun',
    });
    expect(row.services[0].count).toBe(3);
    expect(Number(row.locationLat)).toBe(41.36);
  });

  it('har daqiqa: raqam ulashgan mehmon bog‘lanadi va birlashadi; ikki operatornikiga tegilmaydi', async () => {
    const c = await person({ telegramChatId: 'j-5' });
    const guest = await make({ source: 'bot_chat', chatId: 'j-5' });
    const call = await make({
      source: 'missed_call',
      customerId: c.id,
      ownerId: op.id,
      missedCalls: 1,
    });
    const c2 = await person();
    const op2 = await ds.getRepository(User).save(
      ds.getRepository(User).create({
        companyId: COMPANY,
        fullName: 'Operator Vali',
        phone: '+998933330012',
        passwordHash: 'x',
        role: UserRole.OPERATOR,
      }),
    );
    await make({ source: 'call', customerId: c2.id, ownerId: op.id });
    await make({ source: 'call', customerId: c2.id, ownerId: op2.id });
    expect(await joinKnownPeople(ds.manager)).toBe(1);
    expect(await get(guest.id)).toMatchObject({
      status: 'merged',
      mergedIntoId: call.id,
    });
    expect(await get(call.id)).toMatchObject({
      chatId: 'j-5',
      status: 'pending',
    });
    expect(await openOf(c2)).toHaveLength(2);
    expect(await joinKnownPeople(ds.manager)).toBe(0);
  });

  it('telefon murojaatidan ulangan Telegram’ga yoziladi; ulanmagan bo‘lsa — yo‘q', async () => {
    const c = await person({ telegramChatId: 'j-6' });
    const call = await make({
      source: 'call',
      customerId: c.id,
      firstContactAt: minutesAgo(5),
    });
    expect((await service.findOne(call.id)).chatId).toBe('j-6');
    await ds
      .getRepository(Company)
      .update(
        { id: COMPANY },
        { telegramBotToken: '1:x', telegramBotUsername: 'sinov_bot' },
      );
    const sent = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true } as Response);
    try {
      expect(await chat().thread(call.id)).toMatchObject({
        canReply: true,
        aiAvailable: false,
      });
      await chat().reply(call.id, 'Haydovchi yo‘lda', op.id);
      expect(JSON.parse(sent.mock.calls[0][1]!.body as string).chat_id).toBe(
        'j-6',
      );
      expect((await get(call.id)).chatId).toBe('j-6');
    } finally {
      sent.mockRestore();
      await ds
        .getRepository(Company)
        .update(
          { id: COMPANY },
          { telegramBotToken: null, telegramBotUsername: null },
        );
    }
    const none = await make({
      source: 'call',
      customerId: (await person()).id,
    });
    await expect(chat().thread(none.id)).rejects.toThrow('topilmadi');
  });

  it('kelishuvdan keyin yozsa — «Keyinroq» dan «Javob kutmoqda» ga; oldingi xabari — yo‘q', async () => {
    const later = {
      callbackAt: new Date(Date.now() + 86_400_000),
      handledAt: minutesAgo(30),
      firstContactAt: minutesAgo(30),
    };
    const a = await make({ source: 'bot_chat', chatId: 'j-7', ...later });
    await tg('j-7', 'in', 60, { requestId: a.id });
    expect(ids(await list('waiting'))).toEqual([]);
    expect(ids(await list('later'))).toEqual([a.id]);
    await tg('j-7', 'in', 5, { requestId: a.id });
    expect(ids(await list('waiting'))).toEqual([a.id]);
    expect(ids(await list('later'))).toEqual([]);
  });

  it('qaytgan mijoz — ishdagi oldingi operatoriga, bir marta', async () => {
    const c = await person();
    await make({
      source: 'call',
      status: 'not_order',
      customerId: c.id,
      ownerId: op.id,
      handledAt: minutesAgo(600),
    });
    const back = await make({
      source: 'missed_call',
      customerId: c.id,
      missedCalls: 1,
    });
    await ds
      .getRepository(User)
      .update({ id: op.id }, { lastSeenAt: minutesAgo(200) });
    expect(await service.returnToPreviousOwner()).toBe(0);
    await ds
      .getRepository(User)
      .update({ id: op.id }, { lastSeenAt: new Date() });
    expect(await service.returnToPreviousOwner()).toBe(1);
    expect((await get(back.id)).ownerId).toBe(op.id);
    // «Bo'shatish» — qaytib kelmaydi.
    await repo().update({ id: back.id }, { ownerId: null, ownerAt: null });
    expect(await service.returnToPreviousOwner()).toBe(0);
  });
});
