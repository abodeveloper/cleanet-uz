import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { formatMonthYear } from '@/lib/format-date';

/**
 * Guard: oy tanlash uchun brauzerning `<input type="month">` i ishlatilmasin.
 *
 * Uning oynasi OS tiliga bog'langan va ilova tilini hisobga olmaydi —
 * o'zbekcha interfeysda ham «September 2026 · Clear · This month» chiqardi,
 * ko'rinishi esa ilovaning boshqa tanlovlaridan keskin farq qilardi.
 * O'rniga `MonthSelect` ishlatiladi: oy nomlari loyihaning o'z lug'atidan.
 */
const SRC = join(__dirname, '..', '..');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.tsx$/.test(name)) out.push(full);
  }
  return out;
}

describe('oy tanlagich', () => {
  it('manbada `type="month"` qolmagan', () => {
    const hits: string[] = [];
    for (const file of walk(SRC)) {
      const text = readFileSync(file, 'utf8');
      text.split('\n').forEach((line, i) => {
        // Izoh qatorlari hisobga olinmaydi — xatoning O'ZI o'sha izohlarda
        // tushuntirilgan, guard esa KODni qidiradi.
        const trimmed = line.trim();
        if (/^(\/\/|\*|\/\*)/.test(trimmed)) return;
        if (/type=(["'])month\1/.test(line)) {
          hits.push(`${file.slice(SRC.length + 1)}:${i + 1}`);
        }
      });
    }
    expect(hits).toEqual([]);
  });

  it('oy nomi ilova lug‘atidan keladi, brauzerdan emas', () => {
    // `formatMonthYear` — `date.months` dan; sarlavhada bosh harf bilan.
    expect(formatMonthYear(2026, 8, 'uz-Latn')).toBe('Sentabr 2026');
    expect(formatMonthYear(2026, 8, 'ru')).not.toContain('September');
  });
});

/**
 * Guard: tarif oynasida O'TGAN oy tanlanmaydi.
 *
 * Oklad o'zgarishi uchun mantiqiy tanlov atigi ikkita — shu oy yoki keyingi
 * oy. O'tgan oyni tanlash yopilgan davrlarga tegadi, lekin hujjatlarni
 * o'zgartirmaydi: summa muzlagan. Ya'ni tanlov ma'nosiz bo'lar va odamni
 * «nega hech narsa o'zgarmadi?» degan savol bilan qoldirardi.
 */
describe('tarif oynasi — faqat shu oy yoki keyingi oy', () => {
  const dialog = readFileSync(
    join(SRC, 'components', 'payroll', 'CompensationPlanDialog.tsx'),
    'utf8',
  );

  it('«qachondan» — BITTA savol, oyna pastida (oklad va oy tanlovi yo‘q)', () => {
    // Oklad olib tashlangan: «shu oy / keyingi oy» tanlovi ham, stavka
    // ostidagi alohida sana maydoni ham yo'q — hammasi `RateEffectivePicker`.
    expect(dialog).not.toContain('compensationPlan.effectiveThisMonth');
    expect(dialog).not.toContain('type="date"');
    expect(dialog).toMatch(/anyDirty \? \(\s*<RateEffectivePicker/);
  });

  it('oy ro‘yxati (MonthSelect) bu oynada ishlatilmaydi', () => {
    // MonthSelect o'tgan oylarni ham ko'rsatadi — bu yerda ular kerak emas.
    expect(dialog).not.toContain('<MonthSelect');
  });
});
