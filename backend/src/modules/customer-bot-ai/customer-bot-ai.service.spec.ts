import { CustomerBotAiService } from './customer-bot-ai.service';
import type { CustomerBotAiFacts } from './customer-bot-ai-rules';

/**
 * Qayta yozdirish tsikli — modelsiz (`LlmClient` mock). Jonli model
 * lokalda ishlamaydi, manba matnini qidirish esa xatti-harakatni
 * isbotlamaydi.
 */
const FACTS: CustomerBotAiFacts = {
  locale: 'uz',
  companyName: 'Toza Gilam',
  hours: null,
  address: null,
  hasPhone: true,
  leadDays: 3,
  priceMode: 'estimate',
  services: [
    {
      id: 'svc-carpet',
      name: 'Gilam yuvish',
      unitType: 'sq_meter',
      price: 15000,
      onSitePrice: null,
      workshop: true,
      onSite: false,
    },
  ],
  customer: null,
  orderingEnabled: true,
  canPayOnline: false,
};

const OK = { answer: '3 × 4 = 12 m², 1 m² — 15 000 so‘m.', intent: 'answer' };
const BAD = { answer: '24 soatda tayyor bo‘ladi.', intent: 'answer' };

function setup(replies: Array<Record<string, unknown> | Error>) {
  const inserts: Array<Record<string, unknown>> = [];
  const repo = {
    query: jest.fn((sql: string) =>
      Promise.resolve(
        sql.includes('COUNT(*)')
          ? [{ chat_today: 0, chat_attempts: 0, company_today: 0 }]
          : [],
      ),
    ),
    insert: jest.fn((row: Record<string, unknown>) => {
      inserts.push(row);
      return Promise.resolve();
    }),
  };
  const calls: Array<{ userText: string }> = [];
  const llm = {
    generateJson: jest.fn((input: { userText: string }) => {
      calls.push(input);
      const next = replies.shift();
      if (next instanceof Error) return Promise.reject(next);
      return Promise.resolve({ data: next, model: 'm', usage: {} });
    }),
  };
  const usage = {
    budgetExhausted: jest.fn(() => Promise.resolve(false)),
    recordCustomerBot: jest.fn(() => Promise.resolve()),
    notifyOwnKeyFailure: jest.fn(() => Promise.resolve()),
  };
  const companyAi = {
    resolveLlmConfig: jest.fn(() => Promise.resolve({ keySource: 'platform' })),
  };
  const service = new CustomerBotAiService(
    { register: jest.fn() } as never,
    companyAi as never,
    llm as never,
    usage as never,
    repo as never,
  );
  const ask = () =>
    service.answer({
      companyId: 'c1',
      chatId: '42',
      customerId: null,
      question: '3x4 gilam qancha, tez bo‘ladimi?',
      facts: FACTS,
    });
  return { ask, inserts, calls, usage };
}

describe('mijoz boti AI — qayta yozdirish', () => {
  it('rad → qayta → javob: ikkala sarf yoziladi, iz «retried»', async () => {
    const t = setup([BAD, OK]);
    const reply = await t.ask();
    expect(reply && typeof reply === 'object' && reply.answer).toBe(OK.answer);
    expect(t.calls).toHaveLength(2);
    expect(t.calls[1].userText).toContain('24');
    expect(t.calls[1].userText).toContain('[TIZIM');
    expect(t.usage.recordCustomerBot).toHaveBeenCalledTimes(2);
    expect(t.inserts).toHaveLength(1);
    expect(t.inserts[0].outcome).toBe('answered');
    expect(String(t.inserts[0].detail)).toMatch(/^retried: numbers/);
  });

  it('rad → rad: bitta «rejected» qatori, ikkala sabab bilan', async () => {
    const t = setup([BAD, BAD]);
    expect(await t.ask()).toBeNull();
    expect(t.calls).toHaveLength(2);
    expect(t.inserts).toHaveLength(1);
    expect(t.inserts[0].outcome).toBe('rejected');
    expect(String(t.inserts[0].detail)).toContain('→');
  });

  it('qayta urinishda model yiqilsa — «failed»', async () => {
    const t = setup([BAD, new Error('503')]);
    expect(await t.ask()).toBeNull();
    expect(t.inserts.map((r) => r.outcome)).toEqual(['failed']);
  });

  it('birinchi javob o‘tsa — bitta chaqiruv', async () => {
    const t = setup([OK]);
    await t.ask();
    expect(t.calls).toHaveLength(1);
    expect(t.inserts[0].detail).toBeNull();
  });

  it('vaqt qolmagan bo‘lsa qayta urinilmaydi', async () => {
    const t = setup([BAD, OK]);
    const now = jest.spyOn(Date, 'now');
    let tick = 0;
    // Har o‘qishda 20 s o‘tgandek: ikkinchi tekshiruvda 40 s o‘tgan.
    now.mockImplementation(() => (tick += 20_000));
    expect(await t.ask()).toBeNull();
    now.mockRestore();
    expect(t.calls).toHaveLength(1);
    expect(t.inserts[0].outcome).toBe('rejected');
  });
});
