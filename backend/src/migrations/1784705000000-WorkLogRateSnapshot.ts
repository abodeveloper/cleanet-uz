import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ish yakunida tarif/foizni work_log da muzlatadi.
 * Keyin xizmat narxi o'zgarsa, eski ish joriy tarif bilan qayta hisoblanmaydi.
 */
export class WorkLogRateSnapshot1784705000000 implements MigrationInterface {
  name = 'WorkLogRateSnapshot1784705000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
        ADD COLUMN IF NOT EXISTS "unit_rate" numeric(14,2),
        ADD COLUMN IF NOT EXISTS "percent" numeric(6,2)
    `);

    // Mavjud yozuvlar: joriy sozlama bo'yicha eng yaxshi taxmin (tarix yo'q).
    await queryRunner.query(`
      UPDATE "order_item_work_logs" l
      SET "unit_rate" = CASE
        WHEN l."role"::text = 'packager' THEN s."packager_rate"
        ELSE s."washer_rate"
      END
      FROM "order_items" i
      JOIN "services" s ON s."id" = i."service_id"
      JOIN "payroll_settings" ps ON ps."company_id" = i."company_id"
      WHERE i."id" = l."order_item_id"
        AND ps."pay_model"::text = 'per_unit'
        AND l."unit_rate" IS NULL
    `);

    await queryRunner.query(`
      UPDATE "order_item_work_logs" l
      SET "percent" = CASE
        WHEN l."role"::text = 'packager' THEN ps."packager_percent"
        ELSE ps."washer_percent"
      END
      FROM "payroll_settings" ps
      WHERE ps."company_id" = l."company_id"
        AND ps."pay_model"::text = 'percent'
        AND l."percent" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
        DROP COLUMN "percent",
        DROP COLUMN "unit_rate"
    `);
  }
}
