/**
 * Korxonani o'chirishda jadvallarni tozalash TARTIBI.
 *
 * Tenant jadvallari orasida `RESTRICT` / `NO ACTION` bog'lanishlar bor
 * (`orders → customers`, `order_items → services`, `money_transfers →
 * money_places` …). Ota jadval boladan OLDIN tozalansa Postgres amalni rad
 * etadi va butun tranzaksiya qaytadi. Ilgari tartib `information_schema`
 * qaytargan tasodifiy tartib edi — ya'ni buyurtmasi bor korxonani o'chirib
 * bo'lmasdi, bo'sh korxonada esa xato sezilmasdi.
 *
 * Sof funksiya: bazaga bog'liq emas, shuning uchun alohida test qilinadi.
 */
export interface PurgeFkEdge {
  /** Bog'lanishni ushlab turgan jadval — avval shu tozalanadi. */
  child: string;
  /** Murojaat qilinayotgan jadval. */
  parent: string;
}

/**
 * Bolalar otalardan oldin keladigan tartib.
 *
 * `CASCADE` / `SET NULL` bog'lanishlar bu yerga uzatilmaydi — ular tartibga
 * bog'liq emas. Aylanma bog'lanish qolsa (hozir yo'q) o'sha jadvallar
 * oxirida, berilgan tartibda qaytadi: baza xatoni o'zi ochiq aytadi.
 */
export function orderTablesForPurge(
  tables: string[],
  edges: PurgeFkEdge[],
): string[] {
  const known = new Set(tables);
  // Har jadvalni nechta tozalanmagan bola ushlab turibdi.
  const blockers = new Map<string, Set<string>>();
  for (const table of tables) blockers.set(table, new Set());
  for (const { child, parent } of edges) {
    if (child === parent || !known.has(child) || !known.has(parent)) continue;
    blockers.get(parent)!.add(child);
  }

  const ordered: string[] = [];
  const remaining = new Set(tables);
  while (remaining.size > 0) {
    const ready = [...remaining].filter(
      (table) => blockers.get(table)!.size === 0,
    );
    if (ready.length === 0) break;
    for (const table of ready) {
      ordered.push(table);
      remaining.delete(table);
      for (const set of blockers.values()) set.delete(table);
    }
  }

  return [...ordered, ...remaining];
}
