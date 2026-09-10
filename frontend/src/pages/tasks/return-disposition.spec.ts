import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Drift-guard: «BILMAYMAN» — TANLOV, «tanlanmagan» emas.
 *
 * Haydovchi buyurtmani sexga qaytarganda to'rt variantdan birini
 * tanlaydi; oxirgisi — «Bilmayman, rahbar hal qilsin». Uning qiymati
 * bo'sh satr (`''`) bo'lganda ikkita alohida holat bitta qiymatga
 * tushib qolgan edi:
 *
 *   • oyna ochilganda `''` — hech narsa tanlanmagan;
 *   • «Bilmayman» tanlanganda ham `''`.
 *
 * Natijada variant tanlangandek KO'RINARDI (chegarasi yonardi), lekin
 * yuborish tugmasi `!disposition` sharti bilan o'chiq turaverardi —
 * ya'ni bu variantni umuman tanlab bo'lmasdi.
 *
 * Serverga esa taqdir YUBORILMAYDI: «bilmayman» degani rahbar qabulda
 * tanlaydi degani, shuning uchun `'unknown'` faqat UI qiymati.
 */
describe('sexga qaytarish — «bilmayman» tanlanadi', () => {
  const web = readFileSync(join(__dirname, 'DriverTaskCard.tsx'), 'utf8');
  const mobile = readFileSync(
    join(
      __dirname,
      '../../../../mobile/src/features/tasks/DriverReturnSheet.tsx',
    ),
    'utf8',
  );

  for (const [name, src] of [
    ['web', web],
    ['mobil', mobile],
  ] as const) {
    it(`${name}: «bilmayman» bo‘sh satr EMAS`, () => {
      expect(src).toMatch(/value: ['"]unknown['"]/);
      // Bo'sh satrli variant qaytib kelmasin.
      expect(src).not.toMatch(/\{ value: ['"]['"], icon/);
    });

    it(`${name}: tanlanmagan holat alohida (null)`, () => {
      expect(src).toMatch(/setDisposition\(null\)|setReturnDisposition\(null\)/);
    });

    it(`${name}: serverga «unknown» yuborilmaydi`, () => {
      expect(src).toMatch(/!==\s*['"]unknown['"]/);
    });
  }
});
