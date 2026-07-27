import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qayta yuvish kategoriyasi: chart uchun barqaror kod,
 * erkin matn (`rewash_reason`) izoh sifatida qoladi.
 */
export class RewashCategory1784707000000 implements MigrationInterface {
  name = 'RewashCategory1784707000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        ADD COLUMN IF NOT EXISTS "rewash_category" character varying(30),
        ADD COLUMN IF NOT EXISTS "rewash_extra_categories" jsonb NOT NULL DEFAULT '[]'::jsonb
    `);
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
        ADD COLUMN IF NOT EXISTS "rewash_category" character varying(30),
        ADD COLUMN IF NOT EXISTS "rewash_extra_categories" jsonb NOT NULL DEFAULT '[]'::jsonb
    `);

    // Eski yozuvlar: matn bor → other, yo‘q → null (chart «—»).
    await queryRunner.query(`
      UPDATE "order_items"
      SET "rewash_category" = 'other'
      WHERE "rewash_reason" IS NOT NULL
        AND TRIM("rewash_reason") <> ''
        AND "rewash_category" IS NULL
    `);
    await queryRunner.query(`
      UPDATE "order_item_work_logs"
      SET "rewash_category" = 'other'
      WHERE "status"::text = 'returned'
        AND "rewash_reason" IS NOT NULL
        AND TRIM("rewash_reason") <> ''
        AND "rewash_category" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
        DROP COLUMN IF EXISTS "rewash_extra_categories",
        DROP COLUMN IF EXISTS "rewash_category"
    `);
    await queryRunner.query(`
      ALTER TABLE "order_items"
        DROP COLUMN IF EXISTS "rewash_extra_categories",
        DROP COLUMN IF EXISTS "rewash_category"
    `);
  }
}
