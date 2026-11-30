import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { CustomerBotAiMessage } from '../../entities/customer-bot-ai-message.entity';
import { CustomerBotAiSuggestion } from '../../entities/customer-bot-ai-suggestion.entity';
import { TelegramChatMessage } from '../../entities/telegram-chat-message.entity';
import { CustomerBotAiLearningService } from './customer-bot-ai-learning.service';

/**
 * AI o'rganish halqasi haqiqiy SQL bilan: operator javobi va undan oldingi
 * mijoz xabarlari juftlanadi, AI bilmagan savol javobsiz keladi; model
 * (soxta) taklif qaytaradi → tasdiqlash `ai.faq` ga yozadi, rad etish yozmaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_ai_learning`,
};
const COMPANY = '66666666-6666-6666-6666-666666666666';
const USER = '55555555-5555-5555-5555-555555555555';
let ds: DataSource;
let service: CustomerBotAiLearningService;
let modelInput: { userText: string } | null = null;
let modelReply: unknown = { items: [] };

const ago = (min: number) => new Date(Date.now() - min * 60_000);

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
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({
      id: COMPANY,
      name: 'Toza Gilam',
      customerBotSettings: {
        ordering: true,
        ai: {
          enabled: true,
          faq: [{ q: 'Dog‘ ketadimi?', a: 'Ko‘pchiligi ketadi.' }],
        },
      } as never,
    }),
  );
  const chat = ds.getRepository(TelegramChatMessage);
  const msg = (o: Partial<TelegramChatMessage>) =>
    chat.create({
      companyId: COMPANY,
      chatId: '100',
      requestId: null,
      sentById: null,
      byAi: false,
      ...o,
    } as TelegramChatMessage);
  await chat.save([
    msg({
      direction: 'in',
      text: 'gilam qancha vaqtda quriydi?',
      sentAt: ago(120),
    }),
    msg({ direction: 'in', text: 'qishda ham quriydimi', sentAt: ago(119) }),
    msg({
      direction: 'out',
      text: 'Odatda 2-3 kunda, qishda ham.',
      sentAt: ago(100),
      byAi: false,
      sentById: USER,
    }),
    // AI javobi — o'rganish manbai EMAS.
    msg({ direction: 'in', text: 'parda yuvasizlarmi', sentAt: ago(90) }),
    msg({
      direction: 'out',
      text: 'Ha, yuvamiz.',
      sentAt: ago(89),
      byAi: true,
    }),
  ]);
  await ds.getRepository(CustomerBotAiMessage).save(
    ds.getRepository(CustomerBotAiMessage).create({
      companyId: COMPANY,
      chatId: '200',
      customerId: null,
      question: 'kafolat berasizlarmi?',
      answer: null,
      intent: 'operator',
      outcome: 'answered',
      detail: null,
    }),
  );
  const llm = {
    generateJson: (input: { userText: string }) => {
      modelInput = input;
      return Promise.resolve({ data: modelReply, model: 'test', usage: null });
    },
  };
  service = new CustomerBotAiLearningService(
    {
      resolveLlmConfig: () =>
        Promise.resolve({ provider: 'gemini', keySource: 'company' }),
    } as never,
    llm as never,
    { recordCustomerBot: () => Promise.resolve() } as never,
    ds.getRepository(CustomerBotAiSuggestion),
  );
});

afterAll(async () => {
  await ds?.destroy();
});

it('material: operator javobi oldingi mijoz xabarlari bilan; AI bilmagani javobsiz; AI javobi yo‘q', async () => {
  modelReply = {
    items: [
      {
        question: 'Gilam qancha vaqtda quriydi?',
        answer: 'Odatda 2–3 kunda quriydi, qishda ham.',
        sources: [0],
      },
      { question: 'Kafolat berasizlarmi?', answer: '', sources: [1] },
      // Mavjud savol-javob — takror, tushadi.
      { question: 'Dog‘ ketadimi?', answer: 'Ha', sources: [0] },
    ],
  };
  expect(await service.run(COMPANY)).toEqual({ status: 'created', count: 2 });
  expect(modelInput!.userText).toContain(
    '[0] Mijoz: gilam qancha vaqtda quriydi?\nqishda ham quriydimi',
  );
  expect(modelInput!.userText).toContain(
    'Operator: Odatda 2-3 kunda, qishda ham.',
  );
  expect(modelInput!.userText).toContain('[1] Mijoz: kafolat berasizlarmi?');
  expect(modelInput!.userText).not.toContain('parda yuvasizlarmi');
  expect(modelInput!.userText).toContain('- Dog‘ ketadimi?');
  const list = await service.list(COMPANY);
  expect(list.map((s) => s.question).sort()).toEqual([
    'Gilam qancha vaqtda quriydi?',
    'Kafolat berasizlarmi?',
  ]);
});

it('tasdiqlash — tahrirlangan matn ai.faq oxiriga; boshqa sozlama saqlanadi', async () => {
  const [dry] = (await service.list(COMPANY)).filter((s) =>
    s.question.startsWith('Gilam'),
  );
  const res = await service.approve(COMPANY, USER, dry.id, {
    question: 'Gilam qancha vaqtda quriydi?',
    answer: 'Odatda 2–3 kunda, qishda ham quriydi.',
  });
  expect(res.faq).toHaveLength(2);
  const company = await ds
    .getRepository(Company)
    .findOneByOrFail({ id: COMPANY });
  const settings = company.customerBotSettings as {
    ordering: boolean;
    ai: { enabled: boolean; faq: { q: string; a: string }[] };
  };
  expect(settings.ordering).toBe(true);
  expect(settings.ai.enabled).toBe(true);
  expect(settings.ai.faq[1]).toEqual({
    q: 'Gilam qancha vaqtda quriydi?',
    a: 'Odatda 2–3 kunda, qishda ham quriydi.',
  });
  const row = await ds
    .getRepository(CustomerBotAiSuggestion)
    .findOneByOrFail({ id: dry.id });
  expect(row.status).toBe('approved');
  expect(row.decidedById).toBe(USER);
  await expect(
    service.approve(COMPANY, USER, dry.id, { question: 'x', answer: 'y' }),
  ).rejects.toThrow('Taklif topilmadi');
});

it('javobsiz taklif javob yozilmaguncha tasdiqlanmaydi; rad etish faqat belgilaydi', async () => {
  const [warranty] = await service.list(COMPANY);
  await expect(
    service.approve(COMPANY, USER, warranty.id, {
      question: warranty.question,
      answer: ' ',
    }),
  ).rejects.toThrow('Savol va javobni yozing');
  await service.reject(COMPANY, USER, warranty.id);
  expect(await service.list(COMPANY)).toHaveLength(0);
  const company = await ds
    .getRepository(Company)
    .findOneByOrFail({ id: COMPANY });
  expect(
    (company.customerBotSettings as { ai: { faq: unknown[] } }).ai.faq,
  ).toHaveLength(2);
});

it('qayta tahlil — avvalgi takliflar (rad etilgani ham) takrorlanmaydi; qo‘lda — soatiga bir marta', async () => {
  modelReply = {
    items: [{ question: 'Kafolat berasizlarmi?', answer: '', sources: [1] }],
  };
  expect(await service.runNow(COMPANY)).toEqual({ status: 'nothing' });
  expect(await service.runNow(COMPANY)).toEqual({ status: 'cooldown' });
});
