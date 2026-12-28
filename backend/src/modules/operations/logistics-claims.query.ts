import type { DataSource } from 'typeorm';

/**
 * Bosqich xabari necha daqiqa oldin ketgan. Farq BAZADA hisoblanadi:
 * `created_at` mintaqasiz ustun, JS'da o'qilsa server mintaqasiga qarab
 * soatlab siljib ketardi.
 */
export async function claimAges(
  db: Pick<DataSource, 'query'>,
  companyId: string,
  keys: string[],
): Promise<Map<string, number>> {
  if (keys.length === 0) return new Map();
  const rows: { reminder_key: string; minutes: string }[] = await db.query(
    `SELECT reminder_key,
            EXTRACT(EPOCH FROM (now() - created_at::timestamptz)) / 60 AS minutes
       FROM notification_reminders
      WHERE company_id = $1 AND reminder_key = ANY($2)`,
    [companyId, keys],
  );
  return new Map(rows.map((r) => [r.reminder_key, Number(r.minutes)]));
}

/** Buyurtmani ochgan faol operator (`operatorTabs` bilan bir qoida). */
export async function openersOf(
  db: Pick<DataSource, 'query'>,
  companyId: string,
  ids: unknown[],
): Promise<Map<string, string>> {
  const orderIds = [...new Set(ids.filter((id) => typeof id === 'string'))];
  if (orderIds.length === 0) return new Map();
  const rows: { id: string; opener: string }[] = await db.query(
    `SELECT o.id, u.id AS opener FROM orders o
       JOIN users u ON u.id = o.operator_id AND u.is_active = true AND u.role = 'operator'
      WHERE o.company_id = $1 AND o.id = ANY($2)`,
    [companyId, orderIds],
  );
  return new Map(rows.map((r) => [r.id, r.opener]));
}
