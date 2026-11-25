import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Mijoz Mini App'i («Kabinet») — xodim qatlamidan AJRATILGAN.
 *
 * Umumiy `api` mijozi xodim tokenini qo'shadi va 401 da login sahifasiga
 * yuboradi; umumiy til do'koni esa brauzerda saqlanadi. Mini App ikkalasini
 * ishlatsa, mijoz so'roviga xodim tokeni qo'shilishi yoki xodimning tili
 * mijoz tiliga almashib qolishi mumkin edi.
 */
const read = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8');
const page = ['CustomerAppPage', 'shared', 'home', 'orders', 'info', 'new-order']
  .map((f) => read(`../../pages/customer-app/${f}.tsx`))
  .join('\n');
const api = read('api/customer-app.api.ts');

describe('Mijoz Mini App — xodim qatlamidan ajratilgan', () => {
  it('o‘z HTTP mijozi; token xotirada, brauzer sessiyasi faqat web-session-store da', () => {
    expect(api).not.toMatch(/from '@\/api'/);
    expect(api).not.toMatch(/localStorage|sessionStorage/);
    // Telegram'da token har ochilishda `initData` bilan qayta beriladi;
    // brauzerda (SMS kod) har kirish pullik — token BITTA faylda saqlanadi.
    expect(page).not.toMatch(/localStorage|sessionStorage/);
    expect(read('web-session-store.ts')).toMatch(/cleanet-kabinet-\$\{companyId\}/);
  });

  it('brauzerda kod javobda kelmaydi va saqlanmaydi', () => {
    const sheet = read('../../pages/customer-app/code-login.tsx');
    expect(sheet).toContain('autoComplete="one-time-code"');
    expect(sheet).not.toMatch(/localStorage|sessionStorage/);
  });

  it('til — mijozning bot tili, umumiy do‘kon emas', () => {
    expect(page).not.toMatch(/useLocaleStore|useTranslation\(/);
  });

  it('marshrut sessiyasiz ochiladi', () => {
    const app = read('../../App.tsx');
    expect(app).toMatch(
      /<Route path="\/tg\/:companyId\/\*" element={<CustomerAppPage \/>} \/>/,
    );
    // Brauzer uchun qisqa havola — o'sha Kabinetga.
    expect(app).toMatch(/<Route path="\/c\/:companyId" element={<CustomerAppShortLink \/>} \/>/);
  });
});

describe('SMS kod maydonini telefon o‘zi to‘ldiradi', () => {
  it('iPhone — one-time-code, Android — WebOTP (faqat kirishda)', () => {
    const src = readFileSync(resolve(__dirname, '../../pages/customer-app/code-login.tsx'), 'utf8');
    expect(src).toContain('autoComplete="one-time-code"');
    expect(src).toContain("otp: { transport: ['sms'] }");
    expect(src).toMatch(/!contactHint \|\| !\('OTPCredential' in window\)/);
  });
});
