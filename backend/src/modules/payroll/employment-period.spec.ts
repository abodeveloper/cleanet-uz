import { readFileSync } from 'fs';
import { join } from 'path';
import { computeBaseSegments } from './payroll-math';

/**
 * Xodimning ISH DAVRI — vaqt o'qida, `is_active` bool emas.
 *
 * Ilgari yagona signal `is_active` edi va uning sanasi yo'q edi, shuning
 * uchun bir xil ma'lumot ikki ekranda ikki xil javob berardi:
 *
 *  - `finalize` nofaol xodimni ro'yxatdan chiqarmasdi — martda ketgan
 *    oylikchi sentabr varaqasida ham TO'LIQ oklad olardi va uning
 *    qoldig'i «Bugun to'lanadi» da abadiy turardi;
 *  - jonli qoldiq esa aksincha — nofaol qilingan zahoti o'sha oyning
 *    ISHLANGAN kunlari ham yo'qolar, oy muhrlanganda qaytib kelardi.
 */
describe('ish davri — asosiy maosh chegarasi', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  const users = readFileSync(
    join(__dirname, '..', 'users', 'users.service.ts'),
    'utf8',
  );

  it('asosiy haq kunlari ketgan kundan keyin olinmaydi', () => {
    expect(service).toContain('u.terminatedAt');
    expect(service).toContain('leftKey === null || key <= leftKey');
  });

  it('nofaollik endi xodimni butunlay o‘tkazib yubormaydi', () => {
    // Eski shakl: `if (!u.isActive && !forceInclude) continue;` — u jonli
    // qoldiqdan ishlangan kunlarni ham olib tashlardi.
    expect(service).not.toContain('!u.isActive && !forceInclude');
    expect(service).not.toContain('const forceInclude =');
  });

  it('nofaol qilinganda sana yoziladi, qayta faollashtirilsa tozalanadi', () => {
    expect(users).toContain('user.terminatedAt = user.isActive ? null : new Date()');
  });

  it('ketgan xodim oyning FAQAT ishlagan kunlari uchun oklad oladi', () => {
    // 30 kunlik oy, xodim 10-kuni ketgan → 10/30 oklad.
    const days = Array.from({ length: 10 }, (_, i) => ({
      key: `2026-09-${String(i + 1).padStart(2, '0')}`,
      wageType: 'monthly',
      baseMonthly: 3_000_000,
      dailyRate: 0,
      worked: true,
    }));
    expect(computeBaseSegments({ days }).amount).toBe(1_000_000);
  });

  it('ketganidan keyingi oyda oklad umuman yozilmaydi', () => {
    expect(computeBaseSegments({ days: [] }).amount).toBe(0);
  });
});
