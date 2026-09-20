import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fullMonthDateRange, monthToDateRange } from './period-range';

/**
 * Guard: davr chegarasi mintaqasiz satr bo'lib QURILMAYDI.
 *
 * `\`${kun}T23:59:59\`` shakli backendda `new Date()` bilan o'qilar va jarayon
 * UTC da ishlagani uchun chegara Toshkent yarim tuniga emas, ertalabki 05:00
 * ga tushardi. Natijada «19 gacha» yopilgan davr aslida 20-sentabr 04:59 da
 * tugar, ekranda esa bir kun keyin ko'rinardi.
 *
 * Endi mijoz faqat KALENDAR KUNINI yuboradi, chegarani server hisoblaydi
 * (`businessDayEdge`). Guard shakl qaytib kelmasligini tekshiradi.
 */
const SRC = join(__dirname, '..', '..');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full));
    } else if (/\.tsx?$/.test(name) && !/\.spec\.tsx?$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

describe('ish haqi davri — mintaqasiz chegara qurilmaydi', () => {
  it('manbada `T00:00:00` / `T23:59:59` yopishtirilmaydi', () => {
    // `stage-timeline` oynalari sana emas, buyum bosqichi haqida — ularda bu
    // shakl uchramaydi, shuning uchun istisno ro'yxati kerak emas.
    const hits: string[] = [];
    for (const file of walk(SRC)) {
      const text = readFileSync(file, 'utf8');
      text.split('\n').forEach((line, i) => {
        // Izoh qatorlari hisobga olinmaydi — xatoning O'ZI shu izohlarda
        // tushuntirilgan, guard esa KODni qidiradi.
        const trimmed = line.trim();
        if (/^(\/\/|\*|\/\*)/.test(trimmed)) return;
        if (/T00:00:00|T23:59:59/.test(line)) {
          hits.push(`${file.slice(SRC.length + 1)}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    expect(hits).toEqual([]);
  });

  it('period-range kalendar kunini qaytaradi (soatsiz)', () => {
    const r = monthToDateRange(new Date('2026-09-19T10:00:00Z'));
    expect(r.from).toBe('2026-09-01');
    expect(r.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.to).not.toContain('T');

    const full = fullMonthDateRange(2026, 8); // sentabr
    expect(full.from).toBe('2026-09-01');
    expect(full.to).toBe('2026-09-30');
  });
});
