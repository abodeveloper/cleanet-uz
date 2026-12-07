import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../../common/enums';
import { AiAssistantLog } from '../../../entities/ai-assistant-log.entity';
import { AiUsageDay } from '../../../entities/ai-usage-day.entity';
import { Company } from '../../../entities/company.entity';
import { NotificationReminder } from '../../../entities/notification-reminder.entity';
import { User } from '../../../entities/user.entity';
import { businessDateKey } from '../../../common/utils/business-time.util';
import {
  AiAssistantLogService,
  DISLIKED_KEEP_DAYS,
} from '../ai-assistant-log.service';
import { AiUsageService } from './ai-usage.service';
import { AI_CUSTOMER_BOT_USER_ID, AI_SYSTEM_USER_ID } from './ai-usage-rules';

/**
 * Super admin «AI nazorat» haqiqiy bazada (2026-12-07): sarf kanal bo'yicha
 * (xodim / mijoz boti / haftalik xulosa), Cleanet kaliti yiqilsa super adminga
 * kuniga bitta xabar, jurnal 👎 bo'yicha saralanadi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_ai_usage`,
};
const COMPANY = '88888888-8888-8888-8888-888888888880';
const PLATFORM = '88888888-8888-8888-8888-888888888881';
const STAFF = '88888888-8888-8888-8888-888888888882';
const SUPER = '88888888-8888-8888-8888-888888888883';
let ds: DataSource;
let usage: AiUsageService;
let logs: AiAssistantLogService;
const delivered: {
  companyId: string;
  to: string;
  type: string;
  title: string;
}[] = [];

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
  const companies = ds.getRepository(Company);
  await companies.save([
    companies.create({ id: COMPANY, name: 'Sinov' }),
    companies.create({ id: PLATFORM, name: 'Cleanet' }),
  ]);
  const users = ds.getRepository(User);
  await users.save([
    users.create({
      id: STAFF,
      companyId: COMPANY,
      role: UserRole.OPERATOR,
      fullName: 'Operator',
      phone: '+998900000011',
      passwordHash: 'x',
    } as Partial<User>),
    users.create({
      id: SUPER,
      companyId: PLATFORM,
      role: UserRole.SUPER_ADMIN,
      fullName: 'Super',
      phone: '+998900000012',
      passwordHash: 'x',
    } as Partial<User>),
  ]);
  const platform = {
    getAiLimits: () =>
      Promise.resolve({
        limits: { dailyUser: 100, monthlyCompanyUsd: 1 },
        prices: {},
      }),
    getLlmConfig: () => Promise.reject(new Error('no key')),
    getOrCreate: () => Promise.resolve({ aiAssistantLogRetentionDays: 7 }),
  };
  usage = new AiUsageService(
    ds.getRepository(AiUsageDay),
    ds.getRepository(NotificationReminder),
    platform as never,
    { control: () => Promise.resolve({ monthlyUsd: null }) } as never,
    {
      deliver: (
        companyId: string,
        rows: { recipientId: string; type: string; title: string }[],
      ) => {
        for (const r of rows)
          delivered.push({
            companyId,
            to: r.recipientId,
            type: r.type,
            title: r.title,
          });
        return Promise.resolve();
      },
    } as never,
  );
  logs = new AiAssistantLogService(
    ds.getRepository(AiAssistantLog),
    ds.getRepository(Company),
    users,
    platform as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

describe('AI nazorat — kanal bo‘yicha sarf', () => {
  it('splits staff, customer bot and weekly brief; totals equal the sum', async () => {
    const day = businessDateKey(new Date());
    const row = (userId: string, questions: number, cost: number) => ({
      companyId: COMPANY,
      userId,
      day,
      questions,
      inputTokens: 100,
      outputTokens: 10,
      costUsd: cost,
      keySource: 'platform' as const,
    });
    await ds
      .getRepository(AiUsageDay)
      .save([
        row(STAFF, 4, 0.2),
        row(AI_CUSTOMER_BOT_USER_ID, 30, 0.5),
        row(AI_SYSTEM_USER_ID, 0, 0.01),
      ] as never);

    const { rows } = await usage.monthly(day.slice(0, 7));
    expect(rows).toHaveLength(1);
    const r = rows[0];
    expect(r.questions).toBe(34);
    expect(r.todayQuestions).toBe(34);
    expect(r.channels.staff).toEqual({ questions: 4, costUsd: 0.2 });
    expect(r.channels.bot).toEqual({ questions: 30, costUsd: 0.5 });
    expect(r.channels.system.questions).toBe(0);
    expect(r.channels.system.costUsd).toBeCloseTo(0.01);
    expect(r.costUsd).toBeCloseTo(0.71);
  });
});

describe('Cleanet kaliti yiqildi — super adminga', () => {
  it('once per provider × reason per day, only to super admins', async () => {
    const e = { provider: 'gemini', model: 'g', reason: 'quota' as const };
    expect(await usage.onPlatformKeyFailed(e)).toBe(true);
    expect(await usage.onPlatformKeyFailed(e)).toBe(false);
    expect(await usage.onPlatformKeyFailed({ ...e, reason: 'auth' })).toBe(
      true,
    );
    expect(delivered).toHaveLength(2);
    expect(
      delivered.every((d) => d.to === SUPER && d.companyId === PLATFORM),
    ).toBe(true);
    expect(delivered[0].type).toBe('ai_platform_key_failed');
    expect(delivered[0].title).toContain('Gemini');
  });
});

describe('Jurnal — baho bo‘yicha', () => {
  it('rating=down returns only disliked answers with the note; stats count them', async () => {
    const repo = ds.getRepository(AiAssistantLog);
    const base = { companyId: COMPANY, userId: STAFF, success: true };
    await repo.save([
      repo.create({
        ...base,
        message: 'a',
        feedback: -1,
        feedbackNote: 'noto‘g‘ri',
      }),
      repo.create({ ...base, message: 'b', feedback: 1 }),
      repo.create({ ...base, message: 'c' }),
      repo.create({ ...base, message: 'd', success: false }),
    ] as never);

    const down = await logs.findPaginated({ rating: 'down' } as never);
    expect(down.data.map((r) => r.message)).toEqual(['a']);
    expect(down.data[0]).toMatchObject({
      feedback: -1,
      feedbackNote: 'noto‘g‘ri',
    });
    const failed = await logs.findPaginated({ rating: 'failed' } as never);
    expect(failed.data.map((r) => r.message)).toEqual(['d']);
    expect((await logs.stats()).disliked).toBe(1);
  });
});

describe('Jurnal tozalash — 👎 saqlanadi', () => {
  it('7 days purge keeps a disliked row until DISLIKED_KEEP_DAYS', async () => {
    const repo = ds.getRepository(AiAssistantLog);
    await repo.clear();
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
    const base = { companyId: COMPANY, userId: STAFF, success: true };
    const saved = await repo.save([
      repo.create({ ...base, message: 'old plain' }),
      repo.create({ ...base, message: 'old disliked', feedback: -1 }),
      repo.create({ ...base, message: 'ancient disliked', feedback: -1 }),
      repo.create({ ...base, message: 'fresh' }),
    ] as never);
    const ids = (saved as unknown as AiAssistantLog[]).map((r) => r.id);
    await ds.query(
      `UPDATE ai_assistant_logs SET created_at = CASE id
         WHEN $1::uuid THEN $5::timestamptz WHEN $2::uuid THEN $5::timestamptz
         WHEN $3::uuid THEN $6::timestamptz ELSE now() END
       WHERE id = ANY($4::uuid[])`,
      [ids[0], ids[1], ids[2], ids, ago(10), ago(DISLIKED_KEEP_DAYS + 1)],
    );
    await logs.purgeOldLogs();
    const left = (await repo.find()).map((r) => r.message).sort();
    expect(left).toEqual(['fresh', 'old disliked']);
  });
});
