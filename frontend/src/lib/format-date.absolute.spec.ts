import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatDateValue } from './format-date';

/**
 * Guard: HUJJATDA nisbiy sana bo'lmaydi.
 *
 * `formatDateValue` odatda «Bugun / Kecha / Ertaga» qaytaradi — ekranda bu
 * qulay. Lekin imzolanadigan oylik ro'yxati chop etilganda qog'ozda
 * «Davr: 1 sentabr 2026 — Ertaga» bo'lib qolgan edi: qog'oz ertasiga qaysi
 * kun haqida ekanini ayta olmaydi.
 */
const NOW = new Date('2026-09-19T07:00:00.000Z'); // Toshkent: 19-sentabr 12:00

describe('absolute: nisbiy nom o‘rniga aniq sana', () => {
  it('bugun/ertaga/kecha ham sana bo‘lib chiqadi', () => {
    const today = '2026-09-19T07:00:00.000Z';
    const tomorrow = '2026-09-20T07:00:00.000Z';
    const yesterday = '2026-09-18T07:00:00.000Z';

    for (const value of [today, tomorrow, yesterday]) {
      const relative = formatDateValue(value, 'uz-Latn', { now: NOW });
      const absolute = formatDateValue(value, 'uz-Latn', {
        now: NOW,
        absolute: true,
      });
      expect(relative).not.toBe(absolute);
      expect(absolute).toMatch(/\d{4}$/);
      expect(absolute).toContain('sentabr');
    }
  });

  it('nisbiy nom o‘z joyida qoladi (odatiy chaqiruv)', () => {
    expect(formatDateValue('2026-09-20T07:00:00.000Z', 'uz-Latn', { now: NOW }))
      .toBe('Ertaga');
  });

  it('uzoq sana ikkala rejimda bir xil', () => {
    const far = '2026-09-01T07:00:00.000Z';
    expect(formatDateValue(far, 'uz-Latn', { now: NOW })).toBe(
      formatDateValue(far, 'uz-Latn', { now: NOW, absolute: true }),
    );
  });
});

/**
 * Chop etiladigan matn `useFormatDate().formatDate` bilan qurilmasin.
 * Manba matni tekshiriladi: davr chegarasi bitta sahifada bir necha joyda
 * chiziladi (tarix qatori, kesishish ogohlantirishi, tasdiq oynasi, chop
 * etish) va ulardan biri unutilsa ekranda ikki xil sana turardi.
 */
describe('ish haqi davri — sahifada nisbiy sana qolmagan', () => {
  const source = readFileSync(
    join(__dirname, '..', 'pages', 'PayrollPage.tsx'),
    'utf8',
  );

  it('PayrollPage faqat formatDateAbsolute ishlatadi', () => {
    const relativeCalls = source
      .split('\n')
      .map((line, i) => ({ line, n: i + 1 }))
      .filter(({ line }) => /(?<!Absolute)\bformatDate\(/.test(line))
      .map(({ line, n }) => `${n}: ${line.trim()}`);

    expect(relativeCalls).toEqual([]);
  });
});
