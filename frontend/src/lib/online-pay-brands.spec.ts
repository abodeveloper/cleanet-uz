import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RAHMAT_ICON, RAHMAT_PAY_BRANDS } from './online-pay-brands';

const file = (src: string) => resolve(__dirname, '../../public', `.${src}`);

describe('Rahmat logotiplari', () => {
  it('har bir belgining fayli bor va ichida kod yo‘q', () => {
    for (const src of [RAHMAT_ICON, '/payment-brands/rahmat.svg', ...RAHMAT_PAY_BRANDS.map((b) => b.src)]) {
      expect(existsSync(file(src)), src).toBe(true);
      expect(readFileSync(file(src), 'utf8')).not.toMatch(/<script|\son\w+=|javascript:/i);
    }
  });

  it('belgilar tanlov emas: Rahmat oynasida tanlanadigan tugma yo‘q', () => {
    const page = readFileSync(resolve(__dirname, '../pages/customer-app/orders.tsx'), 'utf8');
    const sheet = page.slice(page.indexOf('function RahmatPaySheet'), page.indexOf('function PayMethodSheet'));
    expect(sheet).toContain('RAHMAT_PAY_BRANDS');
    expect(sheet).not.toMatch(/role="radio"|<button/);
  });
});
