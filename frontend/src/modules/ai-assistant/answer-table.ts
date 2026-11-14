/**
 * AI javobidagi markdown JADVAL (`| Buyurtma | Mijoz | Summa |`). Ro'yxat
 * bir xil ustunli bo'lsa (buyurtmalar, xodimlar, xizmat solishtirish) model
 * jadval yozadi; ekran uni haqiqiy jadval qilib chizadi va Excel'ga
 * chiqaradi. Sof — UI yo'q.
 *
 * Jadval faqat sarlavha + ajratuvchi (`|---|---|`) bo'lsa taniladi: oqim
 * paytida yarim kelgan birinchi qator oddiy matn bo'lib turadi.
 */

/** Promptdagi chegara bilan bir xil — kattasi chatda o'qilmaydi. */
export const TABLE_MAX_COLUMNS = 6;
export const TABLE_MAX_ROWS = 30;

export type AnswerTable = { header: string[]; rows: string[][] };

export function isTableRow(line: string | undefined): boolean {
  if (!line) return false;
  const t = line.trim();
  return t.startsWith('|') && t.endsWith('|') && t.length > 2;
}

export function isTableSeparator(line: string | undefined): boolean {
  if (!line) return false;
  return /^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(line);
}

export function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/**
 * `start` dan boshlab jadvalni o'qiydi. Jadval bo'lmasa `null`.
 * Qatorlar sarlavha uzunligiga keltiriladi (kam bo'lsa bo'sh katak).
 */
export function readTable(
  lines: string[],
  start: number,
): { table: AnswerTable; end: number } | null {
  if (!isTableRow(lines[start]) || !isTableSeparator(lines[start + 1])) {
    return null;
  }
  const header = splitTableRow(lines[start]).slice(0, TABLE_MAX_COLUMNS);
  const rows: string[][] = [];
  let i = start + 2;
  while (i < lines.length && isTableRow(lines[i])) {
    if (rows.length < TABLE_MAX_ROWS) {
      const cells = splitTableRow(lines[i]).slice(0, header.length);
      while (cells.length < header.length) cells.push('');
      rows.push(cells);
    }
    i += 1;
  }
  return { table: { header, rows }, end: i };
}

/** Excel uchun: markdown belgilari olib tashlangan matn. */
export function plainCell(text: string): string {
  return text.replace(/\*\*/g, '').replace(/`/g, '').trim();
}

/** Jadval → `downloadExcelTable` qatorlari (sarlavha nomi kalit). */
export function tableExportRows(
  table: AnswerTable,
): { headers: string[]; rows: Record<string, string>[] } {
  // Bir xil nomli ustun bo'lsa — kalit to'qnashmasin.
  const headers = table.header.map((h, i, all) => {
    const name = plainCell(h) || `Ustun ${i + 1}`;
    return all.slice(0, i).some((x) => plainCell(x) === plainCell(h))
      ? `${name} (${i + 1})`
      : name;
  });
  return {
    headers,
    rows: table.rows.map((r) =>
      Object.fromEntries(headers.map((h, i) => [h, plainCell(r[i] ?? '')])),
    ),
  };
}
