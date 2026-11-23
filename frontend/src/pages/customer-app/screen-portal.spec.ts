import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Kabinet bloklari `Reveal` (transform animatsiyasi) bilan chiqadi — ichidagi
 * `fixed` ekranga emas, blokka bog'lanib qoladi (bekor qilish oynasi kartaga
 * «qo'shilib» chiqqan edi). Ekranga bog'lanadigan har narsa `ScreenPortal`
 * orqali sahifa ildiziga chizilishi shart. Istisno — `TabShell` pastki menyusi
 * (u hech qanday blok ichida emas).
 */
describe('Kabinet: fixed — faqat ScreenPortal orqali', () => {
  const dir = __dirname;
  const files = readdirSync(dir).filter((f) => f.endsWith('.tsx'));
  for (const f of files) {
    it(f, () => {
      const src = readFileSync(join(dir, f), 'utf8');
      const fixed = (src.match(/className="fixed /g) ?? []).length;
      if (!fixed) return;
      if (f === 'CustomerAppPage.tsx') {
        expect(fixed).toBe(1); // pastki menyu
        return;
      }
      expect(src).toContain('ScreenPortal');
    });
  }
});
