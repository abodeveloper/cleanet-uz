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
