import { TelegramChannel } from '../notifications/channels/telegram.channel';
import { telegramBotAls } from './telegram-bot-context';
import { TelegramCustomerBotService } from './telegram-customer-bot.service';
import { withKabinetButton } from '../notifications/channels/customer-kabinet-button';
import { agreedLead, buttonsFor } from './customer-bot-ai-reply.service';
import { kabinetButton, kabinetOn } from './kabinet-links';
import {
  CUSTOMER_COPY,
  customerKeyboard,
  prospectKeyboard,
  ratingKeyboard,
} from './telegram-customer-copy';

const C = 'c1';
const BASE = 'https://app.test/tg/c1';
const facts = { orderingEnabled: true, canPayOnline: true };
const reply = (intent: string) =>
  ({ answer: 'x', intent, estimate: null, order: null }) as never;

describe('rozi bo‘lgan mehmonga javob', () => {
  it('raqam, manzil va savol takrorlanmaydi', () => {
    expect(
      agreedLead(
        'Zo‘r, ertaga olib ketamiz! Raqamingizni ulashing. Nechta gilam bor?',
      ),
    ).toBe('Zo‘r, ertaga olib ketamiz!');
    expect(agreedLead('Manzilingizni yozing.')).toBe('');
  });
});

describe('bot Kabinetga yo‘naltiradi', () => {
  const old = process.env.FRONTEND_URL;
  afterEach(() => {
    process.env.FRONTEND_URL = old;
  });

  describe('HTTPS manzil bor', () => {
    beforeEach(() => {
      process.env.FRONTEND_URL = 'https://app.test/';
    });

    it('pastki menyu yig‘iladi', () => {
      expect(customerKeyboard({ ordering: true })).toEqual({
        remove_keyboard: true,
      });
      expect(prospectKeyboard({ ordering: true })).toEqual({
        remove_keyboard: true,
      });
    });

    it('AI tugmalari Kabinet sahifasini ochadi; aloqa chatda qoladi', () => {
      const url = (intent: string, linked = true) =>
        buttonsFor(reply(intent), facts, linked, [], C)[0]?.[0];
      expect(url('order')).toMatchObject({
        web_app: { url: `${BASE}/new` },
        style: 'success',
      });
      expect(url('prices')).toMatchObject({
        text: 'Narxlar va hisoblash',
        web_app: { url: `${BASE}/prices` },
      });
      // Raqami ulanmagan odam ham kira oladi — Kabinet o'zi so'raydi.
      expect(url('orders', false)).toMatchObject({
        web_app: { url: `${BASE}/orders` },
      });
      expect(url('contact')).toMatchObject({ callback_data: 'ai:contact' });
    });

    it('xabar tugmasi: buyurtma, qarz, sovg‘a; bahoda oxirida va yashil emas', () => {
      const rows = (m: unknown) =>
        (m as { inline_keyboard: Record<string, unknown>[][] }).inline_keyboard;
      expect(
        rows(
          withKabinetButton(undefined, C, { kind: 'ready', orderNumber: 25 }),
        ),
      ).toEqual([
        [
          {
            text: 'Buyurtmani ko‘rish',
            web_app: { url: `${BASE}/o/25` },
            style: 'success',
          },
        ],
      ]);
      const rated = rows(
        withKabinetButton(ratingKeyboard('o1'), C, {
          kind: 'done',
          orderNumber: 25,
        }),
      );
      expect(rated).toHaveLength(rows(ratingKeyboard('o1')).length + 1);
      expect(rated[rated.length - 1][0]).not.toHaveProperty('style');
      expect(
        rows(withKabinetButton(undefined, C, { kind: 'debt' }))[0][0],
      ).toMatchObject({ web_app: { url: BASE } });
      expect(
        rows(withKabinetButton(undefined, C, { kind: 'gift' }))[0][0],
      ).toMatchObject({ web_app: { url: `${BASE}/bonus` } });
      expect(withKabinetButton(undefined, C, null)).toBeUndefined();
    });

    it('matnlarda pastki menyu yo‘q', () => {
      const texts = [
        CUSTOMER_COPY.unknown(),
        CUSTOMER_COPY.cancelled(),
        CUSTOMER_COPY.aiLimit(),
        CUSTOMER_COPY.aiUnavailable(),
        CUSTOMER_COPY.forwardedToOperator(),
        CUSTOMER_COPY.debtWhere(),
        CUSTOMER_COPY.linked('Ali', 'Chisto', true, true, true),
        CUSTOMER_COPY.linked('Ali', 'Chisto', true, false, false),
        CUSTOMER_COPY.help(true, { ordering: true, ai: true }),
        CUSTOMER_COPY.phoneNotFound('+998', { ordering: true }),
      ].join('\n');
      expect(texts).not.toMatch(/menyu|pastdagi|🧺|📦|💳|💰/i);
    });

    it('salom: buyumlar katalogdan, korxona matni ustun', () => {
      const w = (over = {}) =>
        CUSTOMER_COPY.welcomeKabinet('Chisto Cleaning', {
          items: ['Gilam', 'Ko‘rpa', 'Parda', 'Divan', 'Yostiq'],
          ordering: true,
          ai: true,
          ...over,
        });
      expect(w()).toContain(
        'Chisto Cleaning gilam, ko‘rpa, parda, divan va boshqa buyumlarni yuvadi.',
      );
      expect(w({ items: ['Gilam'] })).toContain(
        'Chisto Cleaning gilamni yuvadi.',
      );
      expect(w({ intro: 'Bugun aksiya' })).toContain('Bugun aksiya');
      expect(w({ fullName: 'Ali' })).toContain('Assalomu alaykum, Ali!');
    });
  });

  it('tarifda Kabinet yo‘q — HTTPS bo‘lsa ham eski menyu va tugmalar', () => {
    process.env.FRONTEND_URL = 'https://app.test';
    const runtime = {
      botKey: 'company:c1',
      companyId: C,
      token: 't',
      botUsername: null,
      kind: 'company' as const,
    };
    telegramBotAls.run({ ...runtime, kabinet: false }, () => {
      expect(kabinetOn()).toBe(false);
      expect(customerKeyboard({ ordering: true })).toHaveProperty('keyboard');
      expect(
        buttonsFor(reply('order'), facts, true, [], C)[0][0],
      ).toMatchObject({ callback_data: 'ai:order' });
    });
    telegramBotAls.run({ ...runtime, kabinet: true }, () =>
      expect(kabinetOn()).toBe(true),
    );
  });

  it('xabar tugmasi ham tarifga bog‘liq (kanal)', async () => {
    process.env.FRONTEND_URL = 'https://app.test';
    const sent: Record<string, unknown>[] = [];
    const old = global.fetch;
    global.fetch = ((_u: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body) as Record<string, unknown>);
      return Promise.resolve({ ok: true });
    }) as never;
    try {
      for (const has of [true, false]) {
        await new TelegramChannel(
          {} as never,
          {
            findOne: () =>
              Promise.resolve({
                telegramBotToken: 't',
                telegramBotUsername: 'b',
              }),
          } as never,
          { findOne: () => Promise.resolve(null) } as never,
          { record: () => Promise.resolve() } as never,
          { has: () => Promise.resolve(has) } as never,
        ).send({
          channel: 'telegram',
          topic: 'customer_ready',
          to: '1',
          text: 'x',
          companyId: C,
          meta: {
            audience: 'customer',
            feed: {
              customerId: 'k',
              orderNumber: 25,
              kind: 'ready',
              title: { uz: 'x', ru: 'x' },
            },
          },
        } as never);
      }
    } finally {
      global.fetch = old;
    }
    expect(JSON.stringify(sent[0])).toContain(`${BASE}/o/25`);
    expect(sent[1]).not.toHaveProperty('reply_markup');
  });

  it('/start: shu suhbatning tugmasi yangilanadi, eski menyu bir marta yig‘iladi', async () => {
    process.env.FRONTEND_URL = 'https://app.test';
    const calls: unknown[][] = [];
    const log =
      (name: string, result: unknown = true) =>
      (...args: unknown[]) => {
        calls.push([name, ...args]);
        return Promise.resolve(result);
      };
    const bot = Object.assign(
      Object.create(TelegramCustomerBotService.prototype) as {
        openKabinetMenu(chatId: string, hadMenu: boolean): Promise<void>;
      },
      {
        menuReady: new Set<string>(),
        api: {
          setChatMenuButton: log('menu', { ok: true }),
          sendMessageId: log('send', 77),
          deleteMessage: log('delete'),
          removeKeyboard: () => ({ remove_keyboard: true }),
        },
      },
    );
    await telegramBotAls.run(
      {
        botKey: 'company:c1',
        companyId: C,
        token: 't',
        botUsername: null,
        kind: 'company',
        kabinet: true,
      },
      async () => {
        await bot.openKabinetMenu('5', true);
        await bot.openKabinetMenu('5', true);
        await bot.openKabinetMenu('6', false);
      },
    );
    expect(calls.map((c) => c[0])).toEqual(['menu', 'send', 'delete', 'menu']);
    expect(calls[0]).toEqual(['menu', BASE, 'Kabinet', undefined, '5']);
    expect(calls[1][3]).toEqual({ remove_keyboard: true });
    expect(calls[2]).toEqual(['delete', '5', 77]);
  });

  it('HTTPS yo‘q — eski tugmalar (zaxira)', () => {
    process.env.FRONTEND_URL = 'http://localhost:5173';
    expect(kabinetOn()).toBe(false);
    expect(kabinetButton(C, 'order')).toBeNull();
    expect(customerKeyboard({ ordering: true })).toHaveProperty('keyboard');
    expect(buttonsFor(reply('prices'), facts, true, [], C)[0][0]).toMatchObject(
      { callback_data: 'ai:prices' },
    );
    expect(
      withKabinetButton(undefined, C, { kind: 'ready', orderNumber: 25 }),
    ).toBeUndefined();
  });
});
