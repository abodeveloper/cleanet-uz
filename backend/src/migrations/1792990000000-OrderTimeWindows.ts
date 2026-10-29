import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kelishilgan vaqt — ORALIQ (`common/utils/time-window.util.ts`).
 * `*_scheduled_at` oraliq boshi bo'lib qoladi, yoniga oxiri va turi.
 * Mavjud yozuvlarda tur bo'sh = aniq vaqt (oldingi ma'no).
 */
export class OrderTimeWindows1792990000000 implements MigrationInterface {
  name = 'OrderTimeWindows1792990000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "pickup_window_end" timestamptz,
      ADD COLUMN IF NOT EXISTS "pickup_window_kind" varchar(8),
      ADD COLUMN IF NOT EXISTS "delivery_window_end" timestamptz,
      ADD COLUMN IF NOT EXISTS "delivery_window_kind" varchar(8)
    `);
    // Soati 00:00 (Toshkent) reja — amalda «faqat sana kelishilgan» edi
    // (tahlil ham uni vaqt bilan solishtirmasdi). Endi bu «kun davomida».
    for (const leg of ['pickup', 'delivery']) {
      await queryRunner.query(`
        UPDATE "orders"
           SET "${leg}_window_kind" = 'day',
               "${leg}_window_end" = "${leg}_scheduled_at" + interval '1 day' - interval '1 millisecond'
         WHERE "${leg}_scheduled_at" IS NOT NULL
           AND "${leg}_window_kind" IS NULL
           AND to_char("${leg}_scheduled_at" AT TIME ZONE 'Asia/Tashkent', 'HH24:MI') = '00:00'
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
      DROP COLUMN IF EXISTS "pickup_window_end",
      DROP COLUMN IF EXISTS "pickup_window_kind",
      DROP COLUMN IF EXISTS "delivery_window_end",
      DROP COLUMN IF EXISTS "delivery_window_kind"
    `);
  }
}
