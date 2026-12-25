import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { UserRole } from '../enums';
import {
  COMPANY_ACTION_CATALOG,
  COMPANY_ACTION_CODES,
} from '../permissions/action-permissions';
import { DEFAULT_RULEBOOK } from './default-rulebook';

/**
 * Shablon matni uchun drift-guard.
 *
 * Uchta xato turini tutadi:
 *  1. sozlanadigan amal bajaruvchisining ROL NOMI matnda yozilgani;
 *  2. tizimda mavjud bo'lmagan ATAMA («kechirim» ← «kechish»);
 *  3. shablon tayangan sahifa/tugma nomi interfeysdan YO'QOLGANI.
 *
 * Uchalasini ham qo'lda ushlab bo'lmaydi: shablon uzun va u vaqt o'tishi
 * bilan to'ldiriladi, interfeys esa mustaqil o'zgaradi.
 */

/**
 * Shablon matni tayanadigan interfeys nomlari.
 * Yangi nom yozsangiz — bu ro'yxatga ham qo'shing.
 */
const UI_TERMS = [
  // Kassa
  'Kunlik yopish',
  'Kunni yopish',
  'Pul topshirish',
  'Qabul qildim',
  "To'lov qabul qilish",
  'Kassadan berilishi kutilmoqda',
  'Pul berildi',
  'Rad etish',
  'Yopilgan kunni tuzatish',
  'Smenani topshirish',
  // Menyu
  'Mening vazifalarim',
  'Tsexga qabul',
  'Ombor',
  'Kassaga topshirish',
  'Hisobim',
  'Natijalarim',
  // Olib kelish / yetkazish
  'Olib kelish',
  'Yetkazib berish',
  'Vazifani olish',
  "Yo'lga chiqishni tasdiqlash",
  'Mashinaga oldim',
  'Tsexga topshirish',
  'Topshirishni bekor qilish',
  'Mashinada',
  'Nuqson kiritish',
  'Avans qabul qilish',
  'Yetkazishni boshlash',
  'Biriktirilmagan',
  'Egallashni bekor qilish',
  "To'lov bilan yakunlash",
  'Tsexga qaytarish',
  'Qaytarishni bekor qilish',
  // Sex
  'Yuvishni boshlash',
  'Yuvildi deb belgilash',
  "Yuvishga qo'shilish",
  'Yuvishni bekor qilish',
  'Qadoqlashni boshlash',
  'Qadoqlandi deb belgilash',
  'Qadoqlashni bekor qilish',
  'Qayta yuvish',
  // Ombor
  "Omborga qo'yish",
  'Omborda',
  'Yetkazish rejalashtirilgan',
  'Topilmadi',
  // Qabul
  'Kelmadi',
  "Yo'qolgan deb belgilash",
  'Topildi',
  // Topilmagan buyum ishi
  "Topilmagan buyumlar",
  'Ishni yopish',
  "Xato yozuv edi — bekor qilish",
  "Tovon to'lanadi",
  "Tovon to'lanmaydi",
  'Chiqimlar',
  'Mijozga tovon',
  // Joyida yuvish
  'Joyida yuvish vazifalari',
  'Ishni boshlash',
  'Yakunlash',
  // Jarima turlari (`penaltyTypes`)
  'Intizom',
  'Sifat buzilishi',
  'Kechish jarimasi',
  'Kassa yetishmovchiligi',
  'Click farqi',
  'Kechikkan yetkazish',
  "Buyum yo'qolgan",
  // Boshqa
  "Tayyor bo'lish muddati",
];

/**
 * «…» ichida bo'lsa ham interfeys nomi EMAS — oddiy iqtibos.
 * Ro'yxat qisqa bo'lsin: har qo'shilgan qator tekshiruvni zaiflashtiradi.
 */
const PROSE_QUOTES = [
  'pul qayerda?',
  "Ehtiyot bo'ling",
  "qo'ying, kerak emas",
  'bajarildi',
  'kechikkan',
  'Menda',
  'qabul tasdiqlashi kutilmoqda',
];

/** Apostrof va harf registri farqi solishtirishga xalaqit bermasin. */
function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[‘’ʻʼ`´']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function readLocale(): string | null {
  const path = resolve(
    __dirname,
    '../../../../frontend/src/i18n/locales/uz-latn.ts',
  );
  return existsSync(path) ? normalize(readFileSync(path, 'utf8')) : null;
}

describe('DEFAULT_RULEBOOK', () => {
  it('kalitlar unikal va shakli to‘g‘ri', () => {
    const keys = DEFAULT_RULEBOOK.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toMatch(/^[a-z][a-z0-9_]*$/);
      // `custom_` — korxonaning o'z bo'limlari uchun ajratilgan prefiks.
      // Shablon uni egallasa, korxona bo'limi shablon bo'limini bosib ketardi.
      expect(key.startsWith('custom_')).toBe(false);
    }
  });

  it('har bo‘limda sarlavha va matn bor', () => {
    for (const section of DEFAULT_RULEBOOK) {
      expect(section.title.trim().length).toBeGreaterThan(0);
      expect(section.title.length).toBeLessThanOrEqual(200);
      expect(section.body.trim().length).toBeGreaterThan(0);
    }
  });

  it('auditoriya faqat haqiqiy rol yoki haqiqiy amal bilan beriladi', () => {
    for (const section of DEFAULT_RULEBOOK) {
      for (const role of section.roles ?? []) {
        expect(Object.values(UserRole)).toContain(role);
        // Super admin korxona qo'llanmasini o'qimaydi.
        expect(role).not.toBe(UserRole.SUPER_ADMIN);
      }
      if (section.action) {
        expect(COMPANY_ACTION_CODES).toContain(section.action);
      }
    }
  });

  it('matnda xom HTML yo‘q', () => {
    // Matn cheklangan markdown bilan chiziladi; HTML kiritilsa u xom
    // holda ko'rinardi (mobil ilovada esa umuman chizilmasdi).
    for (const section of DEFAULT_RULEBOOK) {
      expect(section.body).not.toMatch(/<[a-z/][^>]*>/i);
    }
  });

  it('sozlanadigan amal bajaruvchisining ROL NOMI matnda yozilmagan', () => {
    // Katalogda `assignableRoles` sifatida uchraydigan rol — vazifasi
    // korxonadan korxonaga o'zgaradigan rol. Uni «kim qiladi» ma'nosida
    // nomlash yolg'on bo'ladi.
    //
    // ISTISNO: bo'lim AYNAN o'sha rolga atalgan bo'lsa (`roles` ichida
    // bor) nomlash mumkin — u yerda gap rolning O'Z, sozlanmaydigan
    // ishi haqida ketadi («buyumning asosiy yuvuvchisi»).
    const configurable = new Set<string>(
      COMPANY_ACTION_CODES.flatMap(
        (code) => COMPANY_ACTION_CATALOG[code].assignableRoles,
      ),
    );

    const labels: Record<string, string> = {
      [UserRole.PACKAGER]: 'qadoqlovchi',
      [UserRole.WASHER]: 'yuvuvchi',
      [UserRole.OPERATOR]: 'operator',
      [UserRole.CASHIER]: 'kassir',
    };

    const offenders: string[] = [];
    for (const section of DEFAULT_RULEBOOK) {
      const addressed = new Set<string>(section.roles ?? []);
      const text = section.body.toLowerCase();
      for (const [role, word] of Object.entries(labels)) {
        if (!configurable.has(role) || addressed.has(role)) continue;
        if (text.includes(word)) offenders.push(`${section.key}: ${word}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('tizimda mavjud bo‘lmagan atama ishlatilmagan', () => {
    // Xodim qoidani o'qib, tugmani ekrandan darhol topishi kerak.
    // Yaqin ma'noli, lekin BOSHQA so'z («kechirim») uni izlashga majbur
    // qiladi va qoidani ishonchsiz qilib qo'yadi.
    const mistakes: Record<string, string> = {
      kechirim: 'kechish',
      'kechirib yubor': 'kechish',
      omborxona: 'ombor',
      buyurtmachi: 'mijoz',
      topshiriq: 'vazifa',
      ustaxona: 'tsex',
      shtraf: 'jarima',
      skidka: 'chegirma',
    };

    const offenders: string[] = [];
    for (const section of DEFAULT_RULEBOOK) {
      const text = section.body.toLowerCase();
      for (const [wrong, right] of Object.entries(mistakes)) {
        if (text.includes(wrong)) {
          offenders.push(`${section.key}: «${wrong}» → «${right}»`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('shablon tayangan sahifa va tugma nomlari interfeysda bor', () => {
    // Shablon foydalanuvchini AYNAN ekrandagi nom bilan yo'naltiradi.
    // Interfeysdagi nom o'zgarsa yoki tugma olib tashlansa, qoida
    // mavjud bo'lmagan joyga yuborib qo'yardi.
    const locale = readLocale();
    if (!locale) {
      console.warn(
        'frontend/src/i18n/locales/uz-latn.ts topilmadi — nom tekshiruvi o‘tkazib yuborildi',
      );
      return;
    }

    const missing = UI_TERMS.filter(
      (term) => !locale.includes(normalize(term)),
    );
    expect(missing).toEqual([]);
  });

  it('ishlatilgan har bir UI nomi ro‘yxatda qayd etilgan', () => {
    // «…» ichidagi nom — ekrandagi element degani. Yangisi qo'shilsa
    // `UI_TERMS` ga ham tushsin, aks holda yuqoridagi test uni
    // tekshirmay o'tib ketardi.
    const known = new Set(UI_TERMS.map(normalize));
    const prose = new Set(PROSE_QUOTES.map(normalize));
    const used = new Set<string>();
    for (const section of DEFAULT_RULEBOOK) {
      for (const match of section.body.matchAll(/«([^»]+)»/g)) {
        used.add(normalize(match[1]));
      }
    }
    const untracked = [...used].filter(
      (term) => !known.has(term) && !prose.has(term),
    );
    expect(untracked).toEqual([]);
  });
});
