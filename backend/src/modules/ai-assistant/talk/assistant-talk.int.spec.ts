import { TalkQuotaError } from './gemini-live.client';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AiTalkSession } from '../../../entities/ai-talk-session.entity';
import { AiUsageDay } from '../../../entities/ai-usage-day.entity';
import { NotificationReminder } from '../../../entities/notification-reminder.entity';
import { AiUsageService } from '../llm/ai-usage.service';
import { resolveAiRoleLimits } from '../llm/ai-usage-rules';
import { LlmProviderError } from '../llm/llm-errors';
import { AssistantTalkService } from './assistant-talk.service';

/**
 * Ovozli suhbat haqiqiy bazada: vaqt server soatidan, pul bir marta yoziladi,
 * har yopilish yo'li (tugash, yangi suhbat, jim qolish) hisobdan o'tadi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_ai_talk`,
};
const COMPANY = '88888888-8888-8888-8888-8888888888a0';
const userOf = (n: number, role = UserRole.OPERATOR) =>
  ({
    userId: `88888888-8888-8888-8888-8888888888b${n}`,
    companyId: COMPANY,
    role,
  }) as AuthUser;

let ds: DataSource;
let talk: AssistantTalkService;
let control: {
  enabled: boolean;
  monthlyUsd: number | null;
  talkMinutes: number;
};
const removed: string[] = [];
const emitted: unknown[] = [];
let opened = 0;
let refuse = false;

let engines: Record<string, unknown> = {};
let liveKey = true;
let quota: { until: number; daily: boolean } | null = null;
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
    entities: [join(__dirname, '../../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  const companyAi = {
    control: () =>
      Promise.resolve({
        ownKey: false,
        dailyUser: null,
        roleLimits: resolveAiRoleLimits({}),
        ...control,
      }),
    resolveLlmConfig: () =>
      Promise.resolve({
        keySource: 'platform',
        talk: liveKey ? { apiKey: 'k' } : null,
        ...engines,
      }),
  };
  const usage = new AiUsageService(
    ds.getRepository(AiUsageDay),
    ds.getRepository(NotificationReminder),
    {
      getAiLimits: () =>
        Promise.resolve({
          limits: { dailyUser: 100, monthlyCompanyUsd: 5 },
          prices: null,
        }),
    } as never,
    companyAi as never,
    { deliver: () => Promise.resolve() } as never,
  );
  const live = {
    open: () =>
      quota
        ? Promise.reject(new TalkQuotaError(quota))
        : refuse
          ? Promise.reject(new LlmProviderError('429', 'quota'))
          : Promise.resolve(`i${++opened}`),
    token: () => Promise.resolve('auth_tokens/x'),
    remove: (_k: string, id: string) => {
      removed.push(id);
      return Promise.resolve();
    },
  };
  talk = new AssistantTalkService(
    ds,
    companyAi as never,
    usage,
    live as never,
    { emit: (_e: string, x: unknown) => emitted.push(x) } as never,
    {
      of: () =>
        Promise.resolve({
          name: 'Xodim',
          role: 'operator',
          company: '',
          memories: [],
        }),
    } as never,
  );
}, 60_000);

beforeEach(async () => {
  control = { enabled: true, monthlyUsd: null, talkMinutes: 10 };
  removed.length = 0;
  await ds.query('TRUNCATE ai_talk_sessions, ai_usage_days');
});
afterAll(async () => {
  await ds?.destroy();
});

const back = (id: string, seconds: number) =>
  ds.query(
    `UPDATE ai_talk_sessions SET last_seen_at = now() - make_interval(secs => $2) WHERE id = $1`,
    [id, seconds],
  );
const rowOf = (id: string) =>
  ds.getRepository(AiTalkSession).findOneByOrFail({ id });
const spent = async () => {
  const [r] = await ds.query<Array<{ usd: number; q: number }>>(
    `SELECT COALESCE(SUM(cost_usd),0)::float AS usd, COALESCE(SUM(questions),0)::int AS q FROM ai_usage_days`,
  );
  return r;
};

describe('ovozli suhbat hisobi', () => {
  it('daqiqa berilmagan korxonada yopiq', async () => {
    control.talkMinutes = 0;
    expect(await talk.status(userOf(1))).toMatchObject({
      ready: false,
      secondsLeft: 0,
    });
    await expect(talk.start({}, userOf(1))).rejects.toMatchObject({
      status: 403,
    });
    expect(opened).toBe(0);
  });

  it('vaqt serverdan, pul farq bo‘yicha, savol sanalmaydi', async () => {
    const me = userOf(1);
    const t = await talk.start({}, me);
    expect(t.secondsLeft).toBe(600);
    await back(t.id, 20);
    const usage = { textIn: 3000, audioIn: 600, textOut: 600, audioOut: 300 };
    const a = await talk.beat(t.id, { usage }, me);
    expect(a).toMatchObject({ ended: false, secondsLeft: 580 });
    const first = (await spent()).usd;
    expect(first).toBeCloseTo(0.01035, 5);
    // Eskirgan (kichik) son kelsa — pul kamaymaydi va ikki marta yozilmaydi.
    await talk.beat(t.id, { usage: { ...usage, audioOut: 0 } }, me);
    expect(await spent()).toEqual({ usd: first, q: 0 });
    expect(await talk.status(me)).toEqual({
      ready: true,
      live: true,
      steps: false,
      secondsLeft: 580,
      busyUntil: null,
    });
  });

  it('parallel belgilar bir oraliqni ikki marta yozmaydi', async () => {
    const me = userOf(2);
    const t = await talk.start({}, me);
    await back(t.id, 30);
    await Promise.all([1, 2, 3, 4].map(() => talk.beat(t.id, {}, me)));
    expect((await rowOf(t.id)).seconds).toBe(30);
  });

  it('daqiqa tugasa server tugatadi va qayta boshlanmaydi', async () => {
    const me = userOf(3);
    control.talkMinutes = 1;
    const t = await talk.start({}, me);
    await back(t.id, 61);
    expect(await talk.beat(t.id, {}, me)).toEqual({
      ended: true,
      reason: 'limit',
      secondsLeft: 0,
    });
    expect(removed).toHaveLength(1);
    expect(await talk.beat(t.id, {}, me)).toMatchObject({ reason: 'closed' });
    await expect(talk.reconnect(t.id, me)).rejects.toMatchObject({
      status: 409,
    });
    await expect(talk.start({}, me)).rejects.toMatchObject({ status: 429 });
  });

  it('yangi suhbat eskisini HISOBLAB yopadi', async () => {
    const me = userOf(4);
    const a = await talk.start({}, me);
    await back(a.id, 40);
    const b = await talk.start({}, me);
    expect(b.secondsLeft).toBe(560);
    expect((await rowOf(a.id)).endedAt).not.toBeNull();
    expect((await spent()).usd).toBeCloseTo(0.008, 5);
    expect(await talk.beat(a.id, {}, me)).toMatchObject({ reason: 'replaced' });
  });

  it('jim qolgani yopiladi, uzoq uzilish vaqt bo‘lib yozilmaydi', async () => {
    const me = userOf(5);
    const lost = await talk.start({}, me);
    const alive = await talk.start({}, userOf(6));
    await back(lost.id, 5 * 3600);
    await back(alive.id, 60);
    expect(await talk.sweep()).toBe(1);
    expect((await rowOf(lost.id)).seconds).toBe(150);
    expect((await rowOf(alive.id)).endedAt).toBeNull();
    // Telefon qulflangan edi — «boshqa oynada ochildi» deyilmaydi.
    expect(await talk.beat(lost.id, {}, me)).toMatchObject({
      reason: 'closed',
    });
  });

  it('birovning suhbatiga belgi yuborib bo‘lmaydi', async () => {
    const t = await talk.start({}, userOf(7));
    await back(t.id, 30);
    expect(await talk.beat(t.id, { end: true }, userOf(8))).toMatchObject({
      ended: true,
      reason: 'closed',
    });
    expect((await rowOf(t.id)).endedAt).toBeNull();
  });

  it('oylik hisob tugasa xodim suhbati to‘xtaydi, rahbarniki davom etadi', async () => {
    const staff = userOf(1);
    const owner = userOf(2, UserRole.COMPANY_ADMIN);
    const a = await talk.start({}, staff);
    const b = await talk.start({}, owner);
    control.monthlyUsd = 0.001;
    await back(a.id, 20);
    await back(b.id, 20);
    await talk.beat(a.id, {}, staff);
    expect(await talk.beat(a.id, {}, staff)).toMatchObject({ ended: true });
    expect(await talk.beat(b.id, {}, owner)).toMatchObject({ ended: false });
  });

  it('Cleanet kaliti limiti tugasa: xodimga yumshoq gap, super adminga xabar', async () => {
    refuse = true;
    await expect(talk.start({}, userOf(1))).rejects.toMatchObject({
      status: 503,
      response: { code: 'TALK_UNAVAILABLE' },
    });
    refuse = false;
    expect(emitted).toEqual([
      { provider: 'gemini', model: 'gemini-live-1', reason: 'quota' },
    ]);
    expect(await ds.getRepository(AiTalkSession).count()).toBe(0);
  });

  it('Google kunlik chegarasi: vaqti aytiladi, qayta so‘ralmaydi, zaxira qoladi', async () => {
    const me = userOf(6);
    emitted.length = 0;
    engines = { speech: {}, tts: {} };
    quota = { until: Date.now() + 3600_000, daily: true };
    await expect(talk.start({}, me)).rejects.toMatchObject({
      status: 429,
      response: { code: 'TALK_BUSY' },
    });
    quota = null;
    const before = opened;
    // Chegara ochilguncha Google'ga bormaydi — bekorga xato yig'ilmasin.
    await expect(talk.start({}, me)).rejects.toMatchObject({ status: 429 });
    expect(opened).toBe(before);
    expect(emitted).toHaveLength(1);
    const s = await talk.status(me);
    expect(s).toMatchObject({ ready: true, live: false, steps: true });
    expect(Date.parse(s.busyUntil!)).toBeGreaterThan(Date.now());
    talk['paused'].clear();
    expect(await talk.status(me)).toMatchObject({
      live: true,
      busyUntil: null,
    });
    // Jonli kalit umuman yo'q — faqat zaxira.
    liveKey = false;
    expect(await talk.status(me)).toMatchObject({
      ready: true,
      live: false,
      steps: true,
    });
    engines = {};
    expect(await talk.status(me)).toMatchObject({ ready: false });
    liveKey = true;
  });

  it('tugatish: oxirgi oraliq ham yoziladi, sabab yo‘q', async () => {
    const me = userOf(9);
    const t = await talk.start({}, me);
    await back(t.id, 12);
    expect(await talk.beat(t.id, { end: true }, me)).toMatchObject({
      ended: true,
      reason: null,
    });
    expect((await rowOf(t.id)).seconds).toBe(12);
  });
});
