import { systemPrompt } from '../customer-bot-ai/customer-bot-ai-rules';
import type { CustomerBotAiFacts } from '../customer-bot-ai/customer-bot-ai-rules';
import { CustomerBotAiReplyService } from './customer-bot-ai-reply.service';

/** Operator so'ragan qoralama: hech narsa yuborilmaydi, sababi aytiladi. */
const FACTS = {
  companyName: 'Toza',
  locale: 'uz',
  services: [],
  faq: [],
  customer: { name: 'Kamola', hasOpenRequest: true, openOrders: [] },
} as unknown as CustomerBotAiFacts;

function setup(over: { on?: boolean; pending?: string; answer?: unknown }) {
  const ask = jest.fn((_q: { facts: CustomerBotAiFacts }) =>
    Promise.resolve(
      over.answer === undefined
        ? {
            answer: 'Ha, yuvamiz.',
            intent: 'answer',
            estimate: null,
            lang: 'uz-latn',
          }
        : over.answer,
    ),
  );
  const sendMessage = jest.fn();
  const service = Object.assign(
    Object.create(CustomerBotAiReplyService.prototype) as Record<
      string,
      unknown
    >,
    {
      bridge: { ask },
      api: { sendMessage, sendTyping: sendMessage },
      flow: { aiChatOn: () => Promise.resolve(over.on ?? true) },
      chat: {
        aiMemory: () =>
          Promise.resolve({
            pending: over.pending ?? 'divan yuvasizlarmi?',
            history: [{ role: 'user', text: 'salom' }],
            customerText: 'salom',
            operatorSaid: [],
          }),
        pastChat: () => Promise.resolve([]),
      },
      facts: () => Promise.resolve(FACTS),
    },
  ) as unknown as CustomerBotAiReplyService;
  const draft = () =>
    service.operatorDraft({ companyId: 'c', chatId: '5', customer: null });
  return { draft, ask, sendMessage };
}

describe('operator uchun AI qoralamasi', () => {
  it('matn qaytadi, mijozga hech narsa ketmaydi', async () => {
    const t = setup({});
    expect(await t.draft()).toEqual({ text: 'Ha, yuvamiz.', reason: null });
    expect(t.sendMessage).not.toHaveBeenCalled();
    const { facts } = t.ask.mock.calls[0][0];
    expect(facts.draft).toBe(true);
    // Suhbat ochiq murojaatda ketyapti — «so'rovingiz bor» deyilmasin.
    expect(facts.customer?.hasOpenRequest).toBe(false);
  });
  it.each([
    [{ on: false }, 'off'],
    [{ pending: '' }, 'answered'],
    [{ answer: 'limit' }, 'limit'],
    [{ answer: null }, 'failed'],
  ])('%j — sababi %s', async (over, reason) => {
    expect(await setup(over).draft()).toEqual({ text: null, reason });
  });
  it('qoida faqat qoralamada: operator haqida uchinchi shaxsda gapirilmaydi', () => {
    expect(systemPrompt({ ...FACTS, draft: true })).toMatch(/BU QORALAMA/);
    expect(systemPrompt(FACTS)).not.toMatch(/BU QORALAMA/);
  });
});
