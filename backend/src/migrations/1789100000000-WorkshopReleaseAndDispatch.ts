import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sexdan berib yuborish: jismoniy topshirish vaqti + jurnal turi.
 * Eski ready/out/completed buyurtmalar — gate ularni qulflamasin deb backfill.
 */
export class WorkshopReleaseAndDispatch1789100000000
  implements MigrationInterface
{
  name = 'WorkshopReleaseAndDispatch1789100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "workshop_released_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "workshop_released_by_id" uuid
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
          ADD CONSTRAINT "FK_orders_workshop_released_by"
          FOREIGN KEY ("workshop_released_by_id") REFERENCES "users"("id")
          ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'dispatch_confirmed'
    `);
    // Mavjud navbatni qulflamaslik: allaqachon rejalashtirilgan /
    // yo‘ldagi / yakunlanganlar «berilgan» deb hisoblanadi.
    await queryRunner.query(`
      UPDATE "orders"
      SET "workshop_released_at" = COALESCE(
        "delivery_en_route_at",
        "delivery_driver_assigned_at",
        "delivered_at",
        "updated_at"
      )
      WHERE "workshop_released_at" IS NULL
        AND (
          "status" IN ('ready_for_delivery', 'out_for_delivery', 'completed')
          OR "delivery_en_route_at" IS NOT NULL
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP CONSTRAINT IF EXISTS "FK_orders_workshop_released_by"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "workshop_released_by_id",
        DROP COLUMN IF EXISTS "workshop_released_at"
    `);
    // Enum qiymatini olib tashlab bo‘lmaydi.
  }
}
