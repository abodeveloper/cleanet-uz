import type { DataSource, EntityManager } from 'typeorm';
import type { DateRange } from './date-range.util';

/**
 * Kun yopishdagi kassa farqi: musbat — kamomad, manfiy — ortiqcha. Foyda shu
 * summaga kamayadi. Qayta ochilgan kunning teskari yozuvi ikkala tomonga
 * tushadi, shuning uchun SOF farq olinadi.
 *
 * «Asosiy ko'rsatkichlar» uni ayirmay, «Foyda va zarar» dan boshqa foyda
 * aytardi (2026-12-23) — foyda aytadigan har joy shu funksiyadan o'tadi.
 */
export async function cashDifference(
  db: DataSource | EntityManager,
  companyId: string,
  range: DateRange,
): Promise<number> {
  const [row]: { net: string }[] = await db.query(
    `SELECT COALESCE(SUM(debit - credit), 0) AS net
       FROM ledger_entries
      WHERE company_id = $1 AND account = 'cash_over_short'
        AND occurred_at BETWEEN $2 AND $3`,
    [companyId, range.from, range.to],
  );
  return Number(row?.net ?? 0) || 0;
}
