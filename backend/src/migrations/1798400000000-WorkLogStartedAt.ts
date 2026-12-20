import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ish jurnalida faqat tugagan vaqt bor edi: «parda odatda necha daqiqada
 * dazmollanadi» va «navbatda qancha kutadi» degan savolga tarix yo'q edi.
 * Buyumdagi vaqtlar qayta yuvishda ustidan yoziladi, shuning uchun jurnalga.
 *
 * Eski yozuvlardan faqat ANIQ ma'lumi to'ldiriladi: hozir hisobdagi (`counted`)
 * va buyumdagi vaqt shu urinishniki. Qolgani bo'sh — taxminiy yoki nol
 * davomiylik me'yorni buzardi.
 */
export class WorkLogStartedAt1798400000000 implements MigrationInterface {
  name = 'WorkLogStartedAt1798400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE order_item_work_logs
        ADD COLUMN IF NOT EXISTS ready_at timestamptz,
        ADD COLUMN IF NOT EXISTS started_at timestamptz
    `);
    for (const [role, started, finished] of [
      ['washer', 'washing_started_at', 'washed_at'],
      ['packager', 'packaging_started_at', 'packaged_at'],
    ]) {
      await queryRunner.query(`
        UPDATE order_item_work_logs l
           SET started_at = i.${started}
          FROM order_items i
         WHERE i.id = l.order_item_id
           AND l.role = '${role}'
           AND l.status = 'counted'
           AND l.started_at IS NULL
           AND i.${started} < l.completed_at
           AND ABS(EXTRACT(EPOCH FROM (i.${finished} - l.completed_at))) < 60
      `);
    }
    await queryRunner.query(`
      UPDATE order_item_work_logs l
         SET started_at = w.started_at
        FROM order_item_works w
       WHERE w.order_item_id = l.order_item_id
         AND w.addon_id = l.work_id
         AND l.role = 'extra'
         AND l.status = 'counted'
         AND l.started_at IS NULL
         AND w.done_at = l.completed_at
         AND w.started_at < l.completed_at
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE order_item_work_logs
        DROP COLUMN IF EXISTS ready_at,
        DROP COLUMN IF EXISTS started_at
    `);
  }
}
