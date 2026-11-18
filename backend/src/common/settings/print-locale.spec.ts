import { readFileSync } from 'fs';
import { join } from 'path';
import { PRINT_LOCALES, sanitizePrintLocale } from './print-locale';

/**
 * Guard: chop etish tili — KORXONA sozlamasi. Ro'yxat web interfeys
 * tillari bilan bir xil, chop etish esa xodimning interfeys tilini o'qimaydi.
 */
const FRONTEND = join(__dirname, '../../../../frontend/src');
const read = (rel: string) => readFileSync(join(FRONTEND, rel), 'utf8');

describe('chop etish tili', () => {
  it('noma\'lum qiymat — o\'zbek lotin', () => {
    expect(sanitizePrintLocale('xx')).toBe('uz-Latn');
    expect(sanitizePrintLocale(null)).toBe('uz-Latn');
    expect(sanitizePrintLocale('uz-New')).toBe('uz-New');
  });

  it('ro\'yxat web interfeys tillari bilan bir xil', () => {
    const typeLine = read('i18n/types.ts').match(/export type Locale = ([^;]+);/)?.[1] ?? '';
    const webLocales = [...typeLine.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
    expect([...PRINT_LOCALES].sort()).toEqual(webLocales);
    const hook = read('components/item-labels/use-print-locale.ts');
    for (const locale of PRINT_LOCALES) expect(hook).toContain(`'${locale}'`);
  });

  it('yorliq va chek xodimning interfeys tilini o\'qimaydi', () => {
    const print = read('lib/print-item-labels.tsx');
    expect(print).not.toMatch(/useLocaleStore/);
    expect(print).toMatch(/translateIn\(/);
  });
});
