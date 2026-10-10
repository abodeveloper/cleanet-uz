import type { EntityManager } from 'typeorm';
import { WorkLogRole, WorkLogStatus } from '../../common/enums';

/** Limit oynasiga kiradigan ishlar — qayta yuvish jarimasi ham shu rollarga. */
export const REWASH_WINDOW_ROLES = [
  WorkLogRole.WASHER,
  WorkLogRole.PACKAGER,
  WorkLogRole.ON_SITE_WASHER,
];

/**
 * «Limit + jarima» oynasi — BITTA so'rov (jarima yozish ham, «Qayta yuvish»
 * sahifasidagi «limit» ustuni ham shuni chaqiradi, aks holda ikkalasi
 * ajralib ketib, sahifa jarimaga zid gapirardi).
 *
 * Har xodim uchun: `asOf` gacha tugatilgan OXIRGI `windowSize` ta ish
 * yozuvi (`counted` yoki `returned`), ulardan `countFrom` dan beri
 * QAYTGANLARI. Bitta qaytarish = buyum + qaytarish payti (soniyagacha):
 * menejer bir gilamni yuvib, qadoqlagan bo'lsa ham bu bitta qaytarish.
 * `excludeLogIds` — hozir hisoblanayotgan qaytarishning yozuvlari.
 */
export async function windowReturnCounts(
  manager: EntityManager,
  input: {
    companyId: string;
    workerIds: string[];
    windowSize: number;
    countFrom: Date;
    asOf: Date;
    excludeLogIds?: string[];
  },
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!input.workerIds.length) return out;
  const rows = await manager.query<{ worker_id: string; cnt: string }[]>(
    `SELECT w.worker_id,
            COUNT(DISTINCT w.order_item_id::text || '|' || date_trunc('second', w.returned_at)::text) AS cnt
       FROM (
         SELECT id, worker_id, order_item_id, status, returned_at,
                ROW_NUMBER() OVER (
                  PARTITION BY worker_id ORDER BY completed_at DESC, id DESC
                ) AS rn
           FROM order_item_work_logs
          WHERE company_id = $1
            AND worker_id = ANY($2::uuid[])
            AND role::text = ANY($3::text[])
            AND status::text = ANY($4::text[])
            AND completed_at <= $5
       ) w
      WHERE w.rn <= $6
        AND w.status::text = $7
        AND w.returned_at >= $8
        AND w.returned_at <= $5
        AND NOT (w.id = ANY($9::uuid[]))
      GROUP BY w.worker_id`,
    [
      input.companyId,
      input.workerIds,
      REWASH_WINDOW_ROLES,
      [WorkLogStatus.COUNTED, WorkLogStatus.RETURNED],
      input.asOf,
      Math.max(1, Math.floor(input.windowSize)),
      WorkLogStatus.RETURNED,
      input.countFrom,
      input.excludeLogIds ?? [],
    ],
  );
  for (const r of rows) out.set(r.worker_id, Number(r.cnt) || 0);
  return out;
}
