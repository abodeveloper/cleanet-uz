import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Joyida yuvish domain tozalash:
 * - alohida tashrif vaqti / izoh maydonlari
 * - activity enum qiymatlari
 * - eski on_site yozuvlardan backfill
 */
export class OnSiteWashDomainCleanup1785920000000
  implements MigrationInterface
{
  name = 'OnSiteWashDomainCleanup1785920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "on_site_scheduled_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "on_site_note" text
    `);

    await queryRunner.query(`
      UPDATE "orders"
      SET
        "on_site_scheduled_at" = COALESCE("on_site_scheduled_at", "pickup_scheduled_at"),
        "on_site_note" = COALESCE("on_site_note", "driver_note")
      WHERE "fulfillment_mode" = 'on_site'
    `);

    await queryRunner.query(`
      UPDATE "orders"
      SET
        "pickup_scheduled_at" = NULL,
        "driver_note" = NULL
      WHERE "fulfillment_mode" = 'on_site'
    `);

    for (const value of [
      'on_site_washer_assigned',
      'on_site_en_route',
      'on_site_completed',
      'payment_collected_by_on_site_washer',
    ]) {
      await queryRunner.query(`
        ALTER TYPE "public"."order_activity_logs_activity_type_enum"
          ADD VALUE IF NOT EXISTS '${value}'
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "orders"
      SET
        "pickup_scheduled_at" = COALESCE("pickup_scheduled_at", "on_site_scheduled_at"),
        "driver_note" = COALESCE("driver_note", "on_site_note")
      WHERE "fulfillment_mode" = 'on_site'
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "on_site_scheduled_at",
        DROP COLUMN IF EXISTS "on_site_note"
    `);
  }
}
