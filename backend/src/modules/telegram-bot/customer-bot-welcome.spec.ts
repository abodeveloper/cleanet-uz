import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  sanitizeCustomerBotSettings,
  WELCOME_LINES_MAX,
  WELCOME_TEXT_MAX,
} from '../../common/settings/customer-bot';
import { customerBotProfile } from '../companies/company-telegram.util';
import { CUSTOMER_COPY } from './telegram-customer-copy';
import { withBotLocale } from './telegram-locale';

/**
 * `/start` salomlashuvi — tuzilma qat'iy, mazmun korxonaniki.
 *
 * Ilgari matn hamma korxonada bir xil edi va «Gilam va parda yuvish» deb
 * qotirilgan edi: parda yuvmaydigan korxona boti mijozga yo'q xizmatni
 * va'da qilardi, korxona esa aksiya yoki ish uslubini yoza olmasdi.
 */
describe('Bot salomlashuvi', () => {
  it('standart matn xizmat NOMLAMAYDI', () => {
    for (const loc of ['uz', 'ru'] as const) {
      const text = withBotLocale(loc, () =>
        CUSTOMER_COPY.welcome('Toza Gilam', { ordering: true }),
      );
      expect(text).not.toMatch(/parda|штор/i);
      expect(text).toContain('Toza Gilam');
    }
  });

  it('korxona matni qo‘llanadi va HTML sifatida emas, matn sifatida', () => {
    const text = withBotLocale('uz', () =>
      CUSTOMER_COPY.welcome('Toza Gilam', {
        ordering: true,
        intro: 'Birinchi buyurtmaga 10% chegirma <b>!</b>',
      }),
    );
    expect(text).toContain('Birinchi buyurtmaga 10% chegirma');
    expect(text).toContain('&lt;b&gt;');
  });

  it('bog‘langan mijozga ham korxona matni (aksiya hamma uchun)', () => {
    const text = withBotLocale('uz', () =>
      CUSTOMER_COPY.alreadyLinked('Toza Gilam', true, undefined, '3 kunda tayyor'),
    );
    expect(text).toContain('3 kunda tayyor');
  });
});

describe('Salomlashuv sozlamasi tozalanadi', () => {
  it('uzunlik va qatorlar cheklanadi, bo‘sh — standart', () => {
    const s = sanitizeCustomerBotSettings({
      welcome: {
        uz: Array.from({ length: 10 }, (_, i) => `qator ${i}`).join('\n'),
        ru: '   ',
      },
    });
    expect(s.welcome.uz?.split('\n')).toHaveLength(WELCOME_LINES_MAX);
    expect(s.welcome.ru).toBeNull();
    const long = sanitizeCustomerBotSettings({
      welcome: { uz: 'a'.repeat(900) },
    });
    expect(long.welcome.uz?.length).toBe(WELCOME_TEXT_MAX);
  });

  it('rasm — faqat o‘z yuklamamiz', () => {
    expect(
      sanitizeCustomerBotSettings({ welcomePhoto: '/uploads/a/b.jpg' })
        .welcomePhoto,
    ).toBe('/uploads/a/b.jpg');
    for (const bad of ['https://x.com/a.jpg', '/uploads/../etc/passwd', '/etc/a']) {
      expect(sanitizeCustomerBotSettings({ welcomePhoto: bad }).welcomePhoto).toBeNull();
    }
  });

  it('tavsif ikki tilda — ruscha alohida', () => {
    const p = customerBotProfile({
      name: 'Toza Gilam',
      phone: null,
      customerPhone: null,
      address: null,
      telegramBotDescription: null,
      customerBotSettings: { descriptionRu: 'Стирка ковров за 3 дня' },
    } as never);
    expect(p.descriptionRu).toBe('Стирка ковров за 3 дня');
    expect(p.description).toContain('mijozlari uchun');
  });
});

describe('Sozlamani saqlash mijozlarni botdan UZMAYDI', () => {
  // Forma bitta va har «Saqlash» username yuboradi — ilgari istalgan
  // sozlamani saqlash barcha mijozlarning bot ulanishini o'chirardi.
  it('ulanish faqat token yoki username HAQIQATAN o‘zgarganda tozalanadi', () => {
    const src = readFileSync(
      resolve(__dirname, '../companies/companies.service.ts'),
      'utf8',
    );
    const fn = src.slice(src.indexOf('async updateMyCompany('));
    const clear = fn.slice(0, fn.indexOf('clearCustomerTelegramLinks(saved.id)'));
    expect(clear).toContain('const botChanged =');
    expect(clear).toMatch(/hasBot && \(!hadBot \|\| botChanged\)/);
    expect(fn).not.toMatch(/dto\.telegramBotToken \|\| dto\.telegramBotUsername/);
  });
});

describe('AI bilimi — ochilgan yil va mo‘ljal (sanitize)', () => {
  const ai = (v: Record<string, unknown>) =>
    sanitizeCustomerBotSettings({ ai: v }).ai;
  it('yil — 1950 dan joriy yilgacha butun son, satr ham qabul', () => {
    expect(ai({ foundedYear: 2015 }).foundedYear).toBe(2015);
    expect(ai({ foundedYear: '2018' }).foundedYear).toBe(2018);
    expect(ai({ foundedYear: 1900 }).foundedYear).toBeNull();
    expect(ai({ foundedYear: 2999 }).foundedYear).toBeNull();
    expect(ai({ foundedYear: 2015.5 }).foundedYear).toBeNull();
    expect(ai({}).foundedYear).toBeNull();
  });
  it('mo‘ljal — bitta qator, havolasiz, uzunligi cheklangan', () => {
    expect(ai({ landmark: '  Bozor\n yonida  ' }).landmark).toBe('Bozor yonida');
    expect(ai({ landmark: 'https://evil.uz bozor yonida' }).landmark).toBe(
      'bozor yonida',
    );
    expect(ai({ landmark: '   ' }).landmark).toBeNull();
    expect(ai({ landmark: 'x'.repeat(400) }).landmark).toHaveLength(150);
  });
});
