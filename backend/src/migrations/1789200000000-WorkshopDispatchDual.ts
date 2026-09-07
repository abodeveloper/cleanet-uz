import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sexdan berish — dual tasdiq: sex va haydovchi alohida.
 * `workshop_released_at` faqat ikkalasi bo‘lgach (mijoz olib ketishda — faqat sex).
 */
export class WorkshopDispatchDual1789200000000 implements MigrationInterface {
  name = 'WorkshopDispatchDual1789200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "workshop_dispatch_staff_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "workshop_dispatch_staff_by_id" uuid,
        ADD COLUMN IF NOT EXISTS "workshop_dispatch_driver_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "workshop_dispatch_driver_by_id" uuid
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
          ADD CONSTRAINT "FK_orders_workshop_dispatch_staff_by"
          FOREIGN KEY ("workshop_dispatch_staff_by_id") REFERENCES "users"("id")
          ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
          ADD CONSTRAINT "FK_orders_workshop_dispatch_driver_by"
          FOREIGN KEY ("workshop_dispatch_driver_by_id") REFERENCES "users"("id")
          ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'dispatch_staff_handed'
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'dispatch_driver_received'
    `);

    // Eski «berilgan» buyurtmalar — dual to‘liq deb hisoblanadi.
    await queryRunner.query(`
      UPDATE "orders"
      SET
        "workshop_dispatch_staff_at" = COALESCE(
          "workshop_dispatch_staff_at",
          "workshop_released_at"
        ),
        "workshop_dispatch_staff_by_id" = COALESCE(
          "workshop_dispatch_staff_by_id",
          "workshop_released_by_id"
        ),
        "workshop_dispatch_driver_at" = CASE
          WHEN "delivery_mode" = 'customer' THEN "workshop_dispatch_driver_at"
          ELSE COALESCE(
            "workshop_dispatch_driver_at",
            "workshop_released_at"
          )
        END,
        "workshop_dispatch_driver_by_id" = CASE
          WHEN "delivery_mode" = 'customer' THEN "workshop_dispatch_driver_by_id"
          ELSE COALESCE(
            "workshop_dispatch_driver_by_id",
            "delivery_driver_id",
            "workshop_released_by_id"
          )
        END
      WHERE "workshop_released_at" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP CONSTRAINT IF EXISTS "FK_orders_workshop_dispatch_staff_by",
        DROP CONSTRAINT IF EXISTS "FK_orders_workshop_dispatch_driver_by"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "workshop_dispatch_staff_by_id",
        DROP COLUMN IF EXISTS "workshop_dispatch_staff_at",
        DROP COLUMN IF EXISTS "workshop_dispatch_driver_by_id",
        DROP COLUMN IF EXISTS "workshop_dispatch_driver_at"
    `);
  }
}
