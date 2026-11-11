import { MigrationInterface, QueryRunner } from 'typeorm';

/** Olib ketishda imzolangan shartnoma rasmi: sozlama, rasmlar va «imzolamadi» izi. */
export class PickupContract1793140000000 implements MigrationInterface {
  name = 'PickupContract1793140000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "pickup_contract_required" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "pickup_contract_required_at" timestamptz
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "contract_skipped_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "contract_skip_reason" varchar(255),
        ADD COLUMN IF NOT EXISTS "contract_skipped_by_id" uuid
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_contract_photos" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
        "order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
        "photo" bytea NOT NULL,
        "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_contract_photos_order"
        ON "order_contract_photos" ("order_id")
    `);
    // Jurnal hodisalari — enum qiymati bo'lmasa yozuv INSERT da yiqiladi.
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'contract_attached'
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'contract_skipped'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "order_contract_photos"`);
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "contract_skipped_at",
        DROP COLUMN IF EXISTS "contract_skip_reason",
        DROP COLUMN IF EXISTS "contract_skipped_by_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "pickup_contract_required",
        DROP COLUMN IF EXISTS "pickup_contract_required_at"
    `);
  }
}
