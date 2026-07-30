import { MigrationInterface, QueryRunner } from 'typeorm';

export class OnSiteWash1785900000000 implements MigrationInterface {
  name = 'OnSiteWash1785900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."users_role_enum"
        ADD VALUE IF NOT EXISTS 'on_site_washer'
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_item_work_logs_role_enum"
        ADD VALUE IF NOT EXISTS 'on_site_washer'
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."orders_fulfillment_mode_enum" AS ENUM('workshop', 'on_site');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$
    `);

    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "fulfillment_mode" "public"."orders_fulfillment_mode_enum"
          NOT NULL DEFAULT 'workshop'
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "on_site_washer_id" uuid
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
          ADD CONSTRAINT "FK_orders_on_site_washer"
          FOREIGN KEY ("on_site_washer_id") REFERENCES "users"("id")
          ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_on_site_washer_id"
        ON "orders" ("on_site_washer_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_company_fulfillment_mode"
        ON "orders" ("company_id", "fulfillment_mode")
    `);

    await queryRunner.query(`
      ALTER TABLE "services"
        ADD COLUMN IF NOT EXISTS "on_site_washer_rate" numeric(12,2) NOT NULL DEFAULT 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "services" DROP COLUMN IF EXISTS "on_site_washer_rate"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_orders_company_fulfillment_mode"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_orders_on_site_washer_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "FK_orders_on_site_washer"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "on_site_washer_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "fulfillment_mode"
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "public"."orders_fulfillment_mode_enum"
    `);
  }
}
