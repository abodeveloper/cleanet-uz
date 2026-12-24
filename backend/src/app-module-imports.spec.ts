import 'reflect-metadata';
import { AppModule } from './app.module';

/**
 * Modullar AYLANASI. Fayl darajasidagi aylana (`A → B → A`) `imports`
 * ro'yxatida `undefined` qoldiradi va Nest umuman ishga tushmaydi. Unit testlar
 * ham, `nest build` ham buni ko'rmaydi: 2026-12-24 da AI modulining
 * `UsersModule` ni ulashi serverni ko'tarmay qo'yardi. Tuzatish — modulni
 * ulamaslik yoki ikkala tomonda `forwardRef`.
 */
type Entry =
  | undefined
  | (abstract new (...args: never[]) => unknown)
  | { module?: unknown; forwardRef?: () => unknown; imports?: unknown[] };

describe('AppModule', () => {
  it('hech bir modulning `imports` ro‘yxatida bo‘sh joy yo‘q', () => {
    const broken: string[] = [];
    const seen = new Set<unknown>();
    const visit = (entry: Entry, from: string): void => {
      if (entry === undefined) {
        broken.push(from);
        return;
      }
      if (typeof entry === 'object') {
        if (entry.forwardRef) return visit(entry.forwardRef() as Entry, from);
        for (const i of entry.imports ?? []) visit(i as Entry, from);
        if (entry.module) visit(entry.module, from);
        return;
      }
      if (seen.has(entry)) return;
      seen.add(entry);
      const list = (Reflect.getMetadata('imports', entry) ?? []) as Entry[];
      list.forEach((i, n) => visit(i, `${entry.name}.imports[${n}]`));
    };
    visit(AppModule, 'AppModule');
    expect(broken).toEqual([]);
    expect(seen.size).toBeGreaterThan(50);
  });
});
