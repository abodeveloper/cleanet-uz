import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/**
 * Guard: har entity biror modulning `TypeOrmModule.forFeature([...])` ida.
 *
 * Ilova `autoLoadEntities: true` bilan ishlaydi — entity faqat forFeature
 * orqali ko'rinadi. Int testlar esa entity'larni glob bilan yuklaydi, shuning
 * uchun ro'yxatdan o'tmagan entity testda ishlaydi-yu, ilovada «No metadata
 * for X» bilan yiqiladi (2026-12-02, `OrderPromotion`).
 */
const SRC = join(__dirname, '..');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.ts$/.test(name) && !/\.spec\.ts$/.test(name) ? [full] : [];
  });
}

it('har entity forFeature orqali ro‘yxatdan o‘tgan', () => {
  const entityClasses = readdirSync(join(SRC, 'entities'))
    .filter((f) => f.endsWith('.entity.ts'))
    .flatMap((f) => {
      const text = readFileSync(join(SRC, 'entities', f), 'utf8');
      return [
        // Oradagi izoh va ko'p qatorli `@Index({...})` ham o'tkaziladi: ilgari
        // bunday entity topilmay, ro'yxatdan o'tmagani sezilmasdi (2027-01-02).
        ...text.matchAll(/^@Entity\([\s\S]*?^export class (\w+)/gm),
      ].map((m) => m[1]);
    });
  expect(entityClasses.length).toBeGreaterThan(0);

  const registered = new Set<string>();
  for (const file of walk(join(SRC, 'modules')).concat(
    walk(join(SRC, 'common')),
    [join(SRC, 'app.module.ts')],
  )) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/forFeature\(\s*\[([\s\S]*?)\]/g)) {
      for (const name of m[1].match(/\w+/g) ?? []) registered.add(name);
    }
  }
  expect(entityClasses.filter((c) => !registered.has(c))).toEqual([]);
});
