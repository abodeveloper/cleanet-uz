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

/**
 * Guard: ochilish ekrani (logo) sakramasin va menyudan tashqarida kutish ham
 * shu ekran bo'lsin (rahbar, 2026-12-22).
 */
describe('ochilish ekrani', () => {
  const flat = (s: string) => s.replace(/\s+/g, ' ');
  const html = flat(readFileSync(join(SRC, '../index.html'), 'utf8'));
  const css = flat(readFileSync(join(SRC, 'index.css'), 'utf8'));

  it('aylantirish chizig‘i index.html va index.css da bir xil', () => {
    for (const rule of [
      '@media (hover: hover) and (pointer: fine) { html { overflow-y: scroll; }',
      '::-webkit-scrollbar { width: 6px; height: 6px; }',
    ]) {
      expect(html).toContain(rule);
      expect(css).toContain(rule);
    }
  });

  it('menyudan tashqaridagi har sahifa `fullScreen`', () => {
    // Yuqori darajadagi yo'llar — 6 bo'shliq; ichkaridagilari chuqurroq turadi.
    const routes = app.slice(app.indexOf('createRoutesFromElements('));
    const top = routes.split(/^ {6}(?=<Route)/m).slice(1).map((r) => r.split(/^ {8}<Route/m)[0]);
    const pages = [...app.matchAll(/^const (\w+) = lazyPage\((.*)\);$/gm)];
    const outside = pages.filter(([, name]) => top.some((r) => r.includes(`<${name} `)));
    expect(outside.map(([, name]) => name)).toEqual(
      expect.arrayContaining(['LoginPage', 'DashboardLayout', 'KioskPage']),
    );
    expect(outside.filter(([, , args]) => !args.includes('fullScreen: true')).map(([, n]) => n)).toEqual([]);
    // Menyu ichida esa aksincha: logo menyuni yopib qo'yardi.
    const full = pages.filter(([, , args]) => args.includes('fullScreen: true'));
    expect(full.length).toBe(outside.length);
  });
});
