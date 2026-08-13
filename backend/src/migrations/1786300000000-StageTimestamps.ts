import { MigrationInterface, QueryRunner } from 'typeorm';

export class StageTimestamps1786300000000 implements MigrationInterface {
  name = 'StageTimestamps1786300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        ADD COLUMN IF NOT EXISTS "queued_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "washing_started_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "packaging_started_at" TIMESTAMPTZ
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "pickup_en_route_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "delivery_en_route_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "pickup_driver_assigned_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "delivery_driver_assigned_at" TIMESTAMPTZ
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        DROP COLUMN IF EXISTS "packaging_started_at",
        DROP COLUMN IF EXISTS "washing_started_at",
        DROP COLUMN IF EXISTS "queued_at"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "delivery_driver_assigned_at",
        DROP COLUMN IF EXISTS "pickup_driver_assigned_at",
        DROP COLUMN IF EXISTS "delivery_en_route_at",
        DROP COLUMN IF EXISTS "pickup_en_route_at"
    `);
  }
}
