import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * Izoh / ogohlantirish — FAQAT `InfoCallout` (`components/common`).
 *
 * Ilgari u bor edi, lekin 30 dan ortiq joyda qo'lda chizilgan
 * sariq/havorang blok turardi: har birida o'z padding'i, burchagi, rangi
 * va ikonkasi — bitta oynada ikki xil ogohlantirish yonma-yon ko'rinardi
 * (foydalanuvchi «Asosiy maosh» ogohlantirishini ko'rsatgan). Guard ikki
 * shaklni tutadi: rangli fonli `<p>` izoh (oddiy satr className — `cn(...)`
 * ichidagi holat rangi, masalan muddat chipi, izoh emas) va ikonka bilan boshlanadigan
 * rangli `<div>` izoh. Ichida tugma/ro'yxat bor AMAL bloklari (topshirish,
 * Click to'lov) bu shaklga tushmaydi — ular izoh emas.
 */
const ROOT = resolve(__dirname, '../..');
const NOTE_BG = String.raw`bg-(?:amber|sky|yellow|blue)-(?:50|100|500\/(?:5|8|10|12|15))`;
const P_NOTE = new RegExp(String.raw`<p\s[^>]*?className="[^"]*\b${NOTE_BG}`, 'g');
const DIV_NOTE = new RegExp(
  String.raw`<div\s+className="[^"]*\b${NOTE_BG}[^"]*">\s*<(?:Info|TriangleAlert|CalendarClock|AlertTriangle)\b`,
  'g',
);

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return full.endsWith('.tsx') ? [full] : [];
  });
}

describe('izoh va ogohlantirish — InfoCallout', () => {
  it('qo‘lda chizilgan rangli izoh qolmagan', () => {
    const hits: string[] = [];
    for (const file of tsxFiles(ROOT)) {
      if (file.endsWith('InfoCallout.tsx')) continue;
      const src = readFileSync(file, 'utf8');
      for (const re of [P_NOTE, DIV_NOTE]) {
        for (const m of src.matchAll(re)) {
          const line = src.slice(0, m.index).split('\n').length;
          hits.push(`${relative(ROOT, file)}:${line}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
