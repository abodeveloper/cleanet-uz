import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `orders.priority` ikkita mustaqil tushunchani bitta ustunda saqlab kelgan edi:
 *
 * - buyurtma TURI (standart / tezkor) — mijoz bilan tuzilgan shartnoma,
 *   ya'ni buyum necha kunda topshiriladi;
 * - SHOSHILINCHLIK — dispetcherlik bayrog'i, «hozir shu bilan shug'ullaning».
 *
 * Bitta enum bo'lgani uchun «standart + shoshilinch» ni ifodalab bo'lmasdi:
 * `urgent` qo'yilishi bilan buyurtma standart ekani (va uning muddati) yo'qolardi.
 * Shu sababli ustun ikkiga bo'linadi.
 *
 * Backfill: `normal` → standart, `express`/`urgent` → tezkor (shoshilinch
 * buyurtma amalda tezkor sifatida ishlangan). Tezkor buyurtmalardagi sabab
 * matni yo'qolmasligi uchun izohga ko'chiriladi — `urgent_reason` faqat
 * shoshilinchga tegishli.
 */
export class OrderTypeAndUrgent1789000000000 implements MigrationInterface {
  name = 'OrderTypeAndUrgent1789000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."orders_order_type_enum" AS ENUM ('standard', 'express');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);

    // Yangi jurnal hodisalari. Eski `priority_changed` ATAYLAB olib
    // tashlanmaydi: bazadagi tarixiy qatorlar shu qiymatda va enumdan
    // chiqarilsa jurnalni o'qib bo'lmay qoladi.
    for (const value of [
      'order_type_changed',
      'order_marked_urgent',
      'order_urgent_cleared',
      'promise_recalculated',
    ]) {
      await queryRunner.query(`
        ALTER TYPE "public"."order_activity_logs_activity_type_enum"
          ADD VALUE IF NOT EXISTS '${value}'
      `);
    }

    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "order_type" "public"."orders_order_type_enum"
          NOT NULL DEFAULT 'standard',
        ADD COLUMN IF NOT EXISTS "is_urgent" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "urgent_reason" character varying(500),
        ADD COLUMN IF NOT EXISTS "urgent_marked_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "urgent_marked_by_id" uuid,
        ADD COLUMN IF NOT EXISTS "promise_manual" boolean NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
          ADD CONSTRAINT "FK_orders_urgent_marked_by_id"
          FOREIGN KEY ("urgent_marked_by_id") REFERENCES "users"("id")
          ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);

    // Korxona darajasidagi o'chirgich: avtomatik va'da yoqilganmi.
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "auto_promise_enabled" boolean NOT NULL DEFAULT true
    `);

    const hasPriority: Array<{ exists: boolean }> = await queryRunner.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'orders' AND column_name = 'priority'
      ) AS "exists"
    `);
    if (!hasPriority[0]?.exists) return;

    // Tezkor buyurtmadagi sabab — endi maydon yo'q, matn izohda qoladi.
    await queryRunner.query(`
      UPDATE "orders"
      SET "notes" = CASE
        WHEN "notes" IS NULL OR btrim("notes") = ''
          THEN 'Tezkor sababi: ' || "priority_reason"
        ELSE "notes" || E'\\n' || 'Tezkor sababi: ' || "priority_reason"
      END
      WHERE "priority" = 'express'
        AND "priority_reason" IS NOT NULL
        AND btrim("priority_reason") <> ''
    `);

    await queryRunner.query(`
      UPDATE "orders" SET
        "order_type" = CASE WHEN "priority" = 'normal' THEN 'standard' ELSE 'express' END::"public"."orders_order_type_enum",
        "is_urgent" = ("priority" = 'urgent'),
        "urgent_reason" = CASE WHEN "priority" = 'urgent' THEN "priority_reason" END,
        -- Mavjud va'dalarni operator qo'lda kiritgan: avtomatik hisoblash
        -- ularni bosib ketmasin.
        "promise_manual" = ("promised_at" IS NOT NULL)
    `);

    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "priority",
        DROP COLUMN IF EXISTS "priority_reason"
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."orders_priority_enum"`);

    // Sidebar badge'i («nechta shoshilinch bor») har sahifada so'raladi.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_company_urgent"
        ON "orders" ("company_id") WHERE "is_urgent"
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_company_promised_at"
        ON "orders" ("company_id", "promised_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_orders_company_promised_at"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_orders_company_urgent"`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."orders_priority_enum" AS ENUM ('normal', 'express', 'urgent');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "priority" "public"."orders_priority_enum"
          NOT NULL DEFAULT 'normal',
        ADD COLUMN IF NOT EXISTS "priority_reason" character varying(500)
    `);
    await queryRunner.query(`
      UPDATE "orders" SET
        "priority" = CASE
          WHEN "is_urgent" THEN 'urgent'
          WHEN "order_type" = 'express' THEN 'express'
          ELSE 'normal'
        END::"public"."orders_priority_enum",
        "priority_reason" = "urgent_reason"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP CONSTRAINT IF EXISTS "FK_orders_urgent_marked_by_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "order_type",
        DROP COLUMN IF EXISTS "is_urgent",
        DROP COLUMN IF EXISTS "urgent_reason",
        DROP COLUMN IF EXISTS "urgent_marked_at",
        DROP COLUMN IF EXISTS "urgent_marked_by_id",
        DROP COLUMN IF EXISTS "promise_manual"
    `);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."orders_order_type_enum"`,
    );
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "auto_promise_enabled"
    `);
  }
}
