import type { DataSource, EntityManager } from 'typeorm';

/** Yopilgan buyurtmalarning to'lanmagan qismi; `oldDays` — shundan eski qarz. */
export async function openDebt(
  db: DataSource | EntityManager,
  companyId: string,
  oldDays: number,
): Promise<{ total: number; overdue: number; debtors: number }> {
  const [r]: Record<string, string>[] = await db.query(
    `SELECT COALESCE(SUM(rest), 0) AS total,
            COALESCE(SUM(rest) FILTER (WHERE completed_at < now() - make_interval(days => $2::int)), 0) AS overdue,
            COUNT(DISTINCT customer_id) AS debtors
       FROM (SELECT customer_id, completed_at,
                    total_amount - paid_amount - waived_amount AS rest
               FROM orders WHERE company_id = $1 AND status = 'completed') x
      WHERE rest > 0`,
    [companyId, oldDays],
  );
  const n = (v: unknown) => Number(v ?? 0) || 0;
  return {
    total: n(r?.total),
    overdue: n(r?.overdue),
    debtors: n(r?.debtors),
  };
}
