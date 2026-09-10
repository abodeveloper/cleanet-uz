import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

/**
 * KODDAGI enum qiymati MIGRATSIYADA ham bo'lishi kerak.
 *
 * Lokal bazada `DB_SYNCHRONIZE=true` va TypeORM enum tipini o'zi
 * to'g'rilaydi, shuning uchun qiymatni migratsiyaga yozishni unutish
 * ishlab chiqishda SEZILMAYDI. Migratsiya bilan ko'tarilgan bazada esa
 * o'sha qiymat yo'q va yozuv INSERT bosqichida yiqiladi — amal butunlay
 * bajarilmaydi (aynan shu sababdan `order_item_lost`, `order_item_found`,
 * `loss_case_resolved` kabi hodisalar production'da ishlamas edi).
 *
 * Tekshiruv MATN bo'yicha (`'qiymat'` migratsiyalar ichida uchraydimi) —
 * SQL'ni bajarmaydi. Ataylab qo'pol: enum qiymati boshqa maqsadda yozilgan
 * bo'lsa ham o'tib ketadi, lekin BUTUNLAY unutilganini har doim tutadi.
 */
describe('migratsiya ↔ enum sinxronligi', () => {
  const root = join(__dirname, '..');

  const readAll = (dir: string) =>
    readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
      .map((f) => readFileSync(join(dir, f), 'utf8'))
      .join('\n');

  const enumsSource = readFileSync(
    join(root, 'common/enums/index.ts'),
    'utf8',
  );
  const entitiesSource = readAll(join(root, 'entities'));
  const migrationsSource = readAll(join(root, 'migrations'));

  const enumValues = new Map<string, string[]>();
  for (const match of enumsSource.matchAll(
    /export enum (\w+) \{([\s\S]*?)\n\}/g,
  )) {
    enumValues.set(
      match[1],
      [...match[2].matchAll(/=\s*'([^']+)'/g)].map((m) => m[1]),
    );
  }

  // Bazada enum USTUN bo'lib turganlar — faqat ular muhim.
  const dbEnums = [
    ...new Set([...entitiesSource.matchAll(/enum:\s*(\w+)/g)].map((m) => m[1])),
  ]
    .filter((name) => enumValues.has(name))
    .sort();

  it("bazada enum ustun bo'lgan enumlar topildi", () => {
    expect(dbEnums.length).toBeGreaterThan(5);
  });

  it.each(dbEnums)('%s — har bir qiymat migratsiyalarda bor', (name) => {
    const missing = (enumValues.get(name) ?? []).filter(
      (value) => !migrationsSource.includes(`'${value}'`),
    );
    // Xato matni diff'da ko'rinsin: qaysi qiymat va nima qilish kerak.
    const problem = missing.length
      ? `${name}: [${missing.join(', ')}] migratsiyalarda yo'q — ` +
        `migratsiya bilan ko'tarilgan bazada bu qiymat yozilganda so'rov ` +
        `yiqiladi. Yangi migratsiyada ALTER TYPE ... ADD VALUE qo'shing.`
      : '';
    expect(problem).toBe('');
  });
});
