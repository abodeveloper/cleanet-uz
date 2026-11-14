import { readFileSync } from 'fs';
import { join } from 'path';
import {
  CUSTOMER_BOT_COMMANDS,
  CUSTOMER_COPY,
  customerButtonLabels,
  customerKeyboard,
  MAX_BUTTONS_PER_ROW,
  matchCustomerButton,
  prospectKeyboard,
  type CustomerButton,
} from './telegram-customer-copy';
import { withBotLocale } from './telegram-locale';
import { typeset } from './telegram-copy';

/**
 * Telefonda qatordagi tugmalar enini teng bo'lishadi: qatorda 3 ta yoki
 * uzun yozuvli tugma kesilib qolardi (productionda «Joylashuvni yangilash ·
 * Yordam · Til» qatori sig'magan). Shu chegaralar buzilmasin.
 */
const MAX_LABEL = 18;

type Kb = { keyboard: { text: string }[][] };

const KEYBOARDS: [string, () => Kb][] = [
  ['customer', () => customerKeyboard({ ordering: true })],
  ['prospect', () => prospectKeyboard({ ordering: true })],
];

describe('mijoz klaviaturasi — tugmalar sig‘adi', () => {
  for (const locale of ['uz', 'ru'] as const) {
    for (const [name, build] of KEYBOARDS) {
      it(`${name} (${locale}): qatorda ko‘pi bilan ${MAX_BUTTONS_PER_ROW} ta`, () => {
        const kb = withBotLocale(locale, build);
        for (const row of kb.keyboard) {
          expect(row.length).toBeLessThanOrEqual(MAX_BUTTONS_PER_ROW);
        }
      });
      it(`${name} (${locale}): juft qatordagi yozuv qisqa`, () => {
        const kb = withBotLocale(locale, build);
        const long = kb.keyboard
          .filter((row) => row.length > 1)
          .flat()
          .map((b) => b.text)
          .filter((t) => [...t].length > MAX_LABEL);
        expect(long).toEqual([]);
      });
    }
  }

  it('eski yozuvlar ham taniladi (telefonda eski klaviatura qolgan)', () => {
    expect(matchCustomerButton('📦 Mening buyurtmalarim')).toBe('MY_ORDERS');
    expect(matchCustomerButton('📍 Joylashuvni yangilash')).toBe('LOCATION');
    expect(matchCustomerButton('📱 Kontaktni ulashish')).toBe('SHARE_CONTACT');
    expect(matchCustomerButton('📦 Мои заказы')).toBe('MY_ORDERS');
  });

  it('har tugma yozuvi yagona — ikki tugma bir xil matnga ega emas', () => {
    const keys: CustomerButton[] = [
      'ORDER',
      'MY_ORDERS',
      'ACCOUNT',
      'PRICES',
      'CONTACT',
      'LOCATION',
      'HELP',
      'LANGUAGE',
      'CANCEL',
      'SHARE_CONTACT',
      'SEND_LOCATION',
      'SAVED_LOCATION',
      'SKIP',
    ];
    const seen = new Map<string, CustomerButton>();
    for (const k of keys) {
      for (const label of customerButtonLabels(k)) {
        const prev = seen.get(label);
        if (prev && prev !== k) throw new Error(`${label}: ${prev} va ${k}`);
        seen.set(label, k);
      }
    }
  });
});

describe('buyruqlar menyusi — bitta manba', () => {
  it('korxona boti ham CUSTOMER_BOT_COMMANDS dan oladi', () => {
    const src = readFileSync(
      join(__dirname, '..', 'companies', 'companies.service.ts'),
      'utf8',
    );
    expect(src).toContain('CUSTOMER_BOT_COMMANDS.uz');
    expect(src).toContain('CUSTOMER_BOT_COMMANDS.ru');
  });

  it('har buyruq botda ishlov topadi', () => {
    const bot = readFileSync(
      join(__dirname, 'telegram-customer-bot.service.ts'),
      'utf8',
    );
    for (const { command } of CUSTOMER_BOT_COMMANDS.uz) {
      expect(bot).toContain(`/${command}`);
    }
    expect(CUSTOMER_BOT_COMMANDS.ru.map((c) => c.command)).toEqual(
      CUSTOMER_BOT_COMMANDS.uz.map((c) => c.command),
    );
  });
});

/**
 * Dizayn qoidasi: emoji faqat SARLAVHADA, faktlar karta (blockquote)
 * ichida; rangli tugma ekranda BITTA asosiy harakat. Ilgari har qatorda
 * emoji va qalin yorliq turardi («📱 Telefon: …, 📍 Manzil: …») — ko'z
 * muhimini ajratmasdi.
 */
describe('mijoz boti dizayni', () => {
  it('menyuda faqat «Buyurtma berish» rangli (yashil)', () => {
    for (const kb of [
      customerKeyboard({ ordering: true }),
      prospectKeyboard({ ordering: true }),
    ]) {
      const styled = kb.keyboard
        .flat()
        .filter((b) => (b as { style?: string }).style);
      expect(styled).toHaveLength(1);
      expect((styled[0] as { style?: string }).style).toBe('success');
    }
    const plain = customerKeyboard({ ordering: false }).keyboard.flat();
    expect(plain.some((b) => (b as { style?: string }).style)).toBe(false);
  });

  it('mijoz matnlarida qatorma-qator emoji (iconLine/iconBullet) yo‘q', () => {
    for (const file of [
      'telegram-customer-copy.ts',
      'telegram-customer-format.ts',
      'telegram-order-format.ts',
    ]) {
      const src = readFileSync(join(__dirname, file), 'utf8');
      expect(src).not.toMatch(/\biconLine\(|\biconBullet\(|\bsectionPad\(/);
    }
  });
});

/**
 * Bot javoblari — EMOJISIZ sarlavha (`head`). Har xabarning o'z emojisi
 * chatni o'yinchoqqa o'xshatardi — foydalanuvchi «bachkana» degan. Emoji
 * faqat menyu tugmalarida (`cbtn`). Status bildirishnomalari boshqa joyda.
 */
describe('mijoz boti — vazmin ko‘rinish', () => {
  it('mijoz matnlarida emojili sarlavha (`title(`) yo‘q', () => {
    for (const f of [
      'telegram-customer-copy.ts',
      'telegram-customer-format.ts',
      'telegram-order-format.ts',
    ]) {
      const src = readFileSync(join(__dirname, f), 'utf8');
      expect(`${f}: ${/\btitle\(/.test(src)}`).toBe(`${f}: false`);
    }
  });

  it("tutuq belgisi bitta: korxona va AI matnidagi `'` → `‘`", () => {
    expect(typeset("Ko'rpa yuvish bo'ladi")).toBe('Ko‘rpa yuvish bo‘ladi');
    expect(typeset("12' va 'salom'")).toBe("12' va 'salom'");
  });

  it('salomlashuv — ism bilan, «Siz X mijozisiz» yo‘q', () => {
    const t = withBotLocale('uz', () =>
      CUSTOMER_COPY.alreadyLinked(
        'Demo',
        true,
        undefined,
        null,
        true,
        'Ali Valiyev',
      ),
    );
    expect(t).toContain('Assalomu alaykum, Ali Valiyev!');
    expect(t).not.toContain('mijozisiz');
  });
});
