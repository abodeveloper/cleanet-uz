import { MigrationInterface, QueryRunner } from 'typeorm';

export class OrderLogisticsMode1784700000000 implements MigrationInterface {
  name = 'OrderLogisticsMode1784700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."orders_pickup_mode_enum" AS ENUM('driver', 'customer')
    `);
    await queryRunner.query(`
      CREATE TYPE "public"."orders_delivery_mode_enum" AS ENUM('driver', 'customer')
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN "pickup_mode" "public"."orders_pickup_mode_enum" NOT NULL DEFAULT 'driver'
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN "delivery_mode" "public"."orders_delivery_mode_enum" NOT NULL DEFAULT 'driver'
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'customer_dropoff_confirmed'
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'customer_collected'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "delivery_mode"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "pickup_mode"
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "public"."orders_delivery_mode_enum"
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "public"."orders_pickup_mode_enum"
    `);
    // PostgreSQL ENUM qiymatlarini olib tashlash murakkab — activity type lar qoladi.
  }
}
