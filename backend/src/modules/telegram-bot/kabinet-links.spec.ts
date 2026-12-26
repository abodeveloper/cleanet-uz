import { withKabinetButton } from '../notifications/channels/customer-kabinet-button';
import { buttonsFor } from './customer-bot-ai-reply.service';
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
