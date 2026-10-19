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
  it('o‘z HTTP mijozi; token faqat xotirada', () => {
    expect(api).not.toMatch(/from '@\/api'/);
    expect(api).not.toMatch(/localStorage|sessionStorage/);
  });

  it('til — mijozning bot tili, umumiy do‘kon emas', () => {
    expect(page).not.toMatch(/useLocaleStore|useTranslation\(/);
  });

  it('marshrut sessiyasiz ochiladi', () => {
    const app = read('../../App.tsx');
    expect(app).toMatch(
      /<Route path="\/tg\/:companyId\/\*" element={<CustomerAppPage \/>} \/>/,
    );
  });
});
