import type { DataSource } from 'typeorm';
import type { CustomerHistory } from './customer-health-rules';

/** Ritm uchun yetarli tarix (eng siyrak mijoz ham bir necha marta kelgan). */
const HISTORY_DAYS = 900;

/**
 * 3+ yakunlangan buyurtmali mijozlar tarixi — «Tahlil» (`business_health`)
 * va chatdagi `lapsed_customers` UCHUN BITTA so'rov: ikkalasi bir xil
 * ro'yxat aytsin.
 */
export async function loadCustomerHistories(
  db: DataSource,
  companyId: string,
): Promise<CustomerHistory[]> {
  const rows: {
    id: string;
    name: string | null;
    dates: Array<Date | string>;
    spent: string;
  }[] = await db.query(
    `SELECT cu.id, cu.full_name AS name,
            array_agg(o.created_at ORDER BY o.created_at) AS dates,
            COALESCE(SUM(o.total_amount), 0) AS spent
       FROM customers cu
       JOIN orders o ON o.customer_id = cu.id AND o.status = 'completed'
      WHERE cu.company_id = $1
        AND o.created_at >= now() - make_interval(days => ${HISTORY_DAYS})
      GROUP BY cu.id, cu.full_name
     HAVING COUNT(o.id) >= 3`,
    [companyId],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name?.trim() || 'Ismsiz mijoz',
    orderDates: (r.dates ?? []).map((d) => new Date(d).toISOString()),
    spent: Number(r.spent) || 0,
  }));
}
