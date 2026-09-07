import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'qolish / bekor qilish tafsilotlari (kim, qachon, nega, qaysi bosqichdan).
 *
 * Enum qiymati qo'shilishidan KEYINGI alohida migratsiyada: PostgreSQL yangi
 * enum qiymatini u qo'shilgan tranzaksiya ichida ishlatishga ruxsat bermaydi,
 * shuning uchun ustunlar (enum tipidagi) alohida bajarilishi kerak.
 */
export class LostAndCancelledItemColumns1789810000000 implements MigrationInterface {
  name = 'LostAndCancelledItemColumns1789810000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // TypeORM har enum USTUNIGA alohida tip kutadi (`<jadval>_<ustun>_enum`).
    // Umumiy `order_items_item_status_enum` ni qayta ishlatsak
    // `migration:generate` har safar tipni almashtirish migratsiyasini
    // chiqarardi — shuning uchun konvensiyaga amal qilamiz.
    for (const col of ['lost_from_status', 'cancelled_from_status']) {
      await queryRunner.query(`
        DO $$ BEGIN
          CREATE TYPE "public"."order_items_${col}_enum" AS ENUM(
            'pending', 'in_transit', 'queued', 'washing', 'washed',
            'packaging', 'packaged', 'pending_intake', 'pending_storage',
            'in_storage', 'ready_for_delivery', 'out_for_delivery',
            'completed', 'cancelled', 'lost'
          );
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$
      `);
    }

    // FK nomlari TypeORM konvensiyasi bo'yicha (hash). O'z nomimizni qo'ysak
    // `migration:generate` har safar «FK o'zgargan» deb o'chirib-qayta
    // yaratish migratsiyasini chiqarardi.
    await queryRunner.query(`
      ALTER TABLE "order_items"
        ADD COLUMN IF NOT EXISTS "lost_from_status" "public"."order_items_lost_from_status_enum",
        ADD COLUMN IF NOT EXISTS "lost_reason" text,
        ADD COLUMN IF NOT EXISTS "lost_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "lost_by_id" uuid,
        ADD COLUMN IF NOT EXISTS "cancel_reason" text,
        ADD COLUMN IF NOT EXISTS "cancelled_from_status" "public"."order_items_cancelled_from_status_enum",
        ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "cancelled_by_id" uuid
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "order_items"
          ADD CONSTRAINT "FK_b3c592c66d2b5acafc9fa19c7ea"
          FOREIGN KEY ("lost_by_id") REFERENCES "users"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "order_items"
          ADD CONSTRAINT "FK_9654145667a113eb6088ff694a0"
          FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        DROP COLUMN IF EXISTS "lost_from_status",
        DROP COLUMN IF EXISTS "lost_reason",
        DROP COLUMN IF EXISTS "lost_at",
        DROP COLUMN IF EXISTS "lost_by_id",
        DROP COLUMN IF EXISTS "cancel_reason",
        DROP COLUMN IF EXISTS "cancelled_from_status",
        DROP COLUMN IF EXISTS "cancelled_at",
        DROP COLUMN IF EXISTS "cancelled_by_id"
    `);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."order_items_lost_from_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."order_items_cancelled_from_status_enum"`,
    );
  }
}
