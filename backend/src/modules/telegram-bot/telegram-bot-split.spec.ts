import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Guard: ikki bot — ikki auditoriya, aralashmaydi.
 *
 * - Platforma (Cleanet) boti — faqat XODIMLAR (`telegram-bot.service.ts`).
 * - Korxona boti — faqat MIJOZLAR (`telegram-customer-bot.service.ts`).
 *
 * Ilgari bitta servis ikkalasini xizmat qilardi: platforma botida `/start`
 * avval mijozni, keyin xodimni qidirardi, korxona botida esa «Yordam» va
 * «Bekor qilish» chatni xodimlar jadvalidan ham izlardi. Super admin o'z
 * korxonasining botini mijoz sifatida sinaganda xodim deb tanilgan.
 *
 * Mijoz chati korxona bo'yicha: bitta Telegram bir necha korxonaning mijozi
 * bo'lishi tabiiy (indeks `(company_id, telegram_chat_id)`). Ilgari qidiruv
 * global edi va B korxona boti A korxona mijozini «band» deb rad etardi.
 */
const read = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');

const STAFF = read('telegram-bot.service.ts');
const CUSTOMER = read('telegram-customer-bot.service.ts');
const CUSTOMER_FILES = [
  'telegram-customer-bot.service.ts',
  'telegram-customer-flow.service.ts',
  'customer-bot-request.service.ts',
  'customer-rating.service.ts',
];

describe('Telegram — xodim boti va mijoz boti ajratilgan', () => {
  it('korxona boti xodimni TANIMAYDI', () => {
    expect(CUSTOMER).not.toMatch(/\bUser\b|userRepo|findStaff|UserRole/);
  });

  it('kirish nuqtasi korxona botini mijoz servisiga yuboradi', () => {
    expect(STAFF).toMatch(
      /if \(customerBot\) \{[\s\S]*?this\.customerBot\.handleCallback[\s\S]*?this\.customerBot\.handleMessage/,
    );
  });

  it('platforma botida mijoz oqimi yo‘q', () => {
    for (const forbidden of [
      'CUSTOMER_COPY',
      'customerKeyboard',
      'prospectKeyboard',
      'linkCustomer',
      'flow.startOrder',
    ]) {
      expect(STAFF).not.toContain(forbidden);
    }
    // Chat bo'yicha qidiruv faqat xodimlar jadvalida (`findStaff`).
    const withoutFindStaff = STAFF.replace(
      /private findStaff\(chatId: string\) \{[\s\S]*?\n  \}/,
      '',
    );
    expect(withoutFindStaff).not.toContain('telegramChatId');
  });

  it('mijoz chati bo‘yicha har qidiruv KORXONA ichida', () => {
    const offenders: string[] = [];
    for (const file of CUSTOMER_FILES) {
      const src = read(file);
      for (const m of src.matchAll(/where:\s*\{[^}]*telegramChatId[^}]*\}/g)) {
        if (!/companyId/.test(m[0])) offenders.push(`${file}: ${m[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('mijozga Telegram xabari platforma botiga tushib qolmaydi', () => {
    const channel = read('..', 'notifications', 'channels', 'telegram.channel.ts');
    expect(channel).toMatch(
      /if \(isCustomer\) \{[\s\S]*?if \(!companyHasCustomerBot\(company\)\) \{[\s\S]*?return;/,
    );
  });

  it('bazadagi cheklov korxona bo‘yicha', () => {
    const migration = read(
      '..',
      '..',
      'migrations',
      '1792700000000-CustomerChatPerCompany.ts',
    );
    expect(migration).toContain('DROP INDEX IF EXISTS "UQ_customers_telegram_chat_id"');
    expect(migration).toMatch(/ON "customers" \("company_id", "telegram_chat_id"\)/);
  });
});
