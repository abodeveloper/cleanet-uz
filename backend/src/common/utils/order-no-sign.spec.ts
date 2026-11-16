import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/**
 * Buyurtma raqami hamma joyda «№ 12» (belgi + uzilmaydigan bo'shliq),
 * «#12» EMAS — foydalanuvchi bilan kelishilgan (2026-11-16). Guard yangi
 * kodda `#${order…}` / `#{{n}}` qaytib kelmasligini tekshiradi.
 * Istisno: SVG havolasi `url(#id)`, HTML belgi `&#…;`, sahifa langari.
 */
const ROOTS = [
  join(__dirname, '..', '..'),
  join(__dirname, '..', '..', '..', '..', 'frontend', 'src'),
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (
      name === 'node_modules' ||
      name === 'graphify-out' ||
      name === 'migrations'
    )
      continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.spec\./.test(name)) out.push(p);
  }
  return out;
}

const ORDER_TEMPLATE =
  /#\$\{[^}]*(order|Order|num|Num|number|\bn\b|\bx\b)[^}]*\}/;
const ORDER_JSX = /[>\s]#\{[^}]*(order|Order|num|Num|number)[^}]*\}/;
const ORDER_I18N = /#\{\{(n|number|order|orderNumber)\}\}/;

describe('buyurtma raqami — № bilan, # emas', () => {
  it('kod va tarjimalarda «#12» shakli yo‘q', () => {
    const bad: string[] = [];
    for (const root of ROOTS) {
      for (const file of walk(root)) {
        const lines = readFileSync(file, 'utf8').split('\n');
        lines.forEach((line, i) => {
          const code = line.trim();
          if (code.startsWith('//') || code.startsWith('*')) return;
          if (/url\(#|&#|href=/.test(line)) return;
          if (
            ORDER_TEMPLATE.test(line) ||
            ORDER_JSX.test(line) ||
            ORDER_I18N.test(line)
          ) {
            bad.push(`${file.split('/src/')[1]}:${i + 1}`);
          }
        });
      }
    }
    expect(bad).toEqual([]);
  });
});
