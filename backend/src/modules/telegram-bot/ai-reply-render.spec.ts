import { CustomerBotAiReplyService } from './customer-bot-ai-reply.service';
import { CUSTOMER_COPY } from './telegram-customer-copy';
import type { TelegramInlineButton } from './telegram-api.service';

const facts = {
  locale: 'uz',
  services: [],
  customer: null,
  orderingEnabled: true,
  canPayOnline: false,
  phones: ['+998901112233'],
  contactEmpty: false,
  contactMore: false,
};
type Out = {
  html: string;
  buttons: TelegramInlineButton[][];
  askPhone: string | null;
};
const render = (
  reply: Record<string, unknown>,
  o: {
    facts?: Record<string, unknown>;
    question?: string;
    linked?: boolean;
    memory?: Record<string, unknown>;
  } = {},
): Out =>
  (
    CustomerBotAiReplyService.prototype as unknown as {
      render: (...a: unknown[]) => Out;
    }
  ).render(
    {
      answer: 'Javob.',
      estimate: null,
      order: null,
      lang: 'uz-latn',
      ...reply,
    },
    { ...facts, ...o.facts },
    !!o.linked,
    o.question ?? 'savol',
    new Date(),
    [],
    'c1',
    { orderWaySaid: false, operatorTold: false, customerText: '', ...o.memory },
  );

/** Haqiqiy AI bilan injiq mijoz sinovi (2026-12-26) topgan kamchiliklar. */
describe('AI javobining ko‘rinishi', () => {
  it('telefon so‘raldi — raqam javobning o‘zida, bir marta, bo‘sh tugmasiz', () => {
    const r = render({ intent: 'contact', answer: 'Mana raqamimiz.' });
    expect(r.html).toContain('+998 90 111 22 33');
    expect(r.buttons).toEqual([]);
    const twice = render({
      intent: 'contact',
      answer: 'Mana raqamimiz: +998 90 111 22 33.',
    });
    expect(twice.html.match(/111 22 33/g)).toHaveLength(1);
    // Manzil yoki xarita ham bor — tugma izohi bilan qoladi.
    const more = render(
      { intent: 'contact', answer: 'Mana raqamimiz.' },
      { facts: { contactMore: true } },
    );
    expect(more.buttons).toHaveLength(1);
    expect(more.html).toContain('Boshqa aloqa yo‘llari');
  });

  it('operatorga o‘tdi — kim javob berishi bir marta aytiladi', () => {
    const r = render({ intent: 'operator' });
    expect(r.html).toContain('javobini shu yerga yozadi');
    expect(render({ intent: 'operator' }, { linked: true }).html).toContain(
      'siz bilan bog‘lanadi',
    );
    expect(
      render({ intent: 'operator' }, { memory: { operatorTold: true } }).html,
    ).toBe('Javob.');
  });

  it('buyurtmasini so‘ragan mehmondan raqami so‘raladi; umumiy to‘lov savoliga — javob', () => {
    expect(render({ intent: 'orders' }).askPhone).toBe('orders');
    expect(
      render({ intent: 'pay' }, { question: 'qarzim qancha' }).askPhone,
    ).toBe('account');
    const card = render(
      { intent: 'pay', answer: 'To‘lov naqd.' },
      { question: 'karta orqali to‘lasam bo‘ladimi' },
    );
    expect(card.askPhone).toBeNull();
    expect(card.html).toBe('To‘lov naqd.');
    expect(render({ intent: 'orders' }, { linked: true }).askPhone).toBeNull();
  });

  it('kirillda yozgan mijozga tugma ham kirillda', () => {
    const r = render({ intent: 'prices', lang: 'uz-cyrl', answer: 'Жавоб.' });
    expect(r.buttons[0][0].text).not.toMatch(/[a-z]/i);
  });

  it('AI javob bera olmadi — «keyinroq yozing» emas, operatorga ketgani', () => {
    for (const t of [CUSTOMER_COPY.aiUnavailable(), CUSTOMER_COPY.aiLimit()]) {
      expect(t).toContain('operatorga yuborildi');
      expect(t).not.toMatch(/keyin|tugma/i);
    }
    expect(CUSTOMER_COPY.aiUnavailable(true)).toContain('«Buyurtma berish»');
  });
});
