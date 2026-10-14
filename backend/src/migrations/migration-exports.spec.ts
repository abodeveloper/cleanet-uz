import { readdirSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: migratsiya fayli FAQAT bitta migratsiya klassini eksport
 * qiladi.
 *
 * TypeORM `migrations` glob'idagi fayldan HAR BIR eksport qilingan
 * funksiyani migratsiya deb oladi va `new` bilan chaqiradi. Yordamchi
 * funksiya eksport qilingani uchun production'da migratsiyalar umuman
 * ishga tushmagan va backend ko'tarilmagan edi («Cannot read properties of
 * undefined (reading 'startsWith')»). Unit-testlar buni ko'rmaydi —
 * ular migratsiyani TypeORM orqali yuklamaydi. Yordamchi kod raqam bilan
 * boshlanmaydigan alohida faylga qo'yiladi (glob: `[0-9]*-*`).
 */
const MIGRATION_FILE = /^[0-9].*-.*\.ts$/;

describe('migratsiya fayllari — faqat bitta klass eksporti', () => {
  const files = readdirSync(__dirname).filter(
    (f) => MIGRATION_FILE.test(f) && !f.endsWith('.spec.ts'),
  );

  it('migratsiyalar topildi', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('har fayl aynan BITTA funksiya (migratsiya klassi) eksport qiladi', () => {
    const bad: string[] = [];
    for (const file of files) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require(join(__dirname, file)) as Record<string, unknown>;
      const fns = Object.entries(mod).filter(
        ([, v]) => typeof v === 'function',
      );
      if (fns.length !== 1) {
        bad.push(`${file}: ${fns.map(([k]) => k).join(', ') || '(yo‘q)'}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
