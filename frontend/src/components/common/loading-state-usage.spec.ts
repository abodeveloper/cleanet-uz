import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Guard: sahifa va bo'lim yuklanishi — FAQAT `LoadingState`
 * («Sahifa yuklanmoqda…» / «Maʼlumot yuklanmoqda…»; kartaning ichida `bare`).
 *
 * Matn `kind` bilan ajraladi:
 * - `page` — butun sahifa o‘rniga (default, `bare` emas)
 * - `data` — bo‘lim, tab, oyna, karta (`bare` bo‘lsa o‘zi `data`)
 *
 * `components/` dagi chaqiriq sahifa emas — `bare` yoki `kind="data"`
 * bo‘lishi shart; aks holda ochiq sozlama ichida «Sahifa yuklanmoqda»
 * chiqardi (foydalanuvchi shikoyati).
 *
 * Ilgari har sahifa o'zicha yuklanish chizardi: biri kulrang
 * skelet bloklar (`<Skeleton className="h-64" />`), biri
 * `ListLoadingState` kartochkalari, qolgani `LoadingState` — bitta
 * ilovada uch xil «kutib turing». Foydalanuvchi buni ko'rsatgan.
 *
 * Istisno — ro'yxat komponentining o'zi (`PaginatedListView`, `common/`
 * ichida) va to'q fonli ochiq sahifa (`PlatformAboutPage`: oq karta u
 * yerda begona), shuningdek mijozning Telegram Mini App'i
 * (`pages/customer-app/ui.tsx`): u foydalanuvchining TELEGRAM mavzusida
 * chiziladi, xodim interfeysining kartasi u yerda begona — skelet faqat
 * o'sha UI qatlamida, bitta. Qator ichidagi kichik chip o'rinbosari (masalan
 * kalendardagi «7 kun») — bo'lim yuklanishi emas, `components/` da
 * ruxsat.
 */
const SRC = join(__dirname, '..', '..');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.tsx$/.test(name) && !/\.spec\./.test(name)) out.push(full);
  }
  return out;
}

const rel = (f: string) => relative(SRC, f).split('\\').join('/');

const LOADING_TAG = /<LoadingState\b[^>]*\/?>/g;

describe('yuklanish — LoadingState', () => {
  it('ListLoadingState faqat umumiy ro‘yxat komponentida', () => {
    const hits = walk(SRC)
      .filter((f) => !rel(f).startsWith('components/common/'))
      .filter((f) => /<ListLoadingState\b/.test(readFileSync(f, 'utf8')))
      .map(rel);
    expect(hits).toEqual([]);
  });

  it('sahifalarda qo‘lda chizilgan skelet yo‘q', () => {
    const allowed = new Set([
      'pages/PlatformAboutPage.tsx',
      'pages/customer-app/ui.tsx',
    ]);
    const hits = walk(join(SRC, 'pages'))
      .map(rel)
      .filter((f) => !allowed.has(f))
      .filter((f) => /<Skeleton\b/.test(readFileSync(join(SRC, f), 'utf8')));
    expect(hits).toEqual([]);
  });

  it('components/ ichida LoadingState — bare yoki kind="data"', () => {
    const hits: string[] = [];
    for (const f of walk(join(SRC, 'components'))) {
      const path = rel(f);
      if (path === 'components/common/PageHeader.tsx') continue;
      const src = readFileSync(f, 'utf8');
      for (const tag of src.match(LOADING_TAG) ?? []) {
        if (/\bbare\b/.test(tag)) continue;
        if (/\bkind\s*=\s*["']data["']/.test(tag)) continue;
        hits.push(`${path}: ${tag}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
