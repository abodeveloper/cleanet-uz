import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Guard: birinchi ochilish yengil qolsin. Bitta oddiy `import` yetarli —
 * sahifa yoki til fayli yana asosiy bo'lakka qaytadi va buni hech kim
 * sezmaydi (2026-12-18 gacha asosiy fayl 9 MB edi).
 */
const SRC = join(__dirname, '..');
const app = readFileSync(join(SRC, 'App.tsx'), 'utf8');

describe('sahifalar va tillar alohida bo‘lak', () => {
  it('App.tsx sahifani oddiy import qilmaydi', () => {
    expect(app).not.toMatch(/^import [^;]*from '@\/(pages\/|components\/layout\/DashboardLayout)/m);
    expect(app.match(/= lazyPage\(/g)?.length).toBeGreaterThan(80);
  });

  it('til fayllari faqat `import()` bilan ulanadi', () => {
    const hits = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f) && !/\.spec\.ts$/.test(f) && !f.includes('locales'))
      .filter((f) =>
        /^import (?!type)[^;]*from '[^']*locales\//m.test(readFileSync(join(SRC, f), 'utf8')),
      );
    expect(hits).toEqual([]);
  });
});
