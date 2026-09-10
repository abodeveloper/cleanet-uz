import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'qotish ISHLARI (`order_item_loss_cases`).
 *
 * Ilgari yo'qotish faqat buyum holati edi va «hal qilingan» degan tushuncha
 * PULDAN hisoblanardi (`reports.getLosses`: tovon ham, jarima ham 0 bo'lsa —
 * hal qilinmagan). Ya'ni «hali hech kim qaramagan» bilan «tekshirildi, hech
 * kim aybdor emas, zararga yozildi» bir xil ko'rinardi.
 *
 * Endi qaror SAQLANADI: har yo'qotishga ish ochiladi va u natija bilan
 * yopiladi. Pul o'z joyida qoladi (`expenses`, `payroll_adjustments`) —
 * shunchaki endi ishga ham bog'lanadi.
 *
 * KO'CHIRISH: mavjud `lost` buyumlarning har biriga ish ochiladi. Puli
 * borlari darhol yopiq (`compensated` / `written_off`) — bugungi hisobot
 * ularni aynan shunday «hal qilingan» deb ko'rsatardi, ya'ni ekrandagi
 * manzara o'zgarmaydi, faqat endi u hisoblanmaydi, SAQLANADI.
 */
export class OrderItemLossCases1790800000000 implements MigrationInterface {
  name = 'OrderItemLossCases1790800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ish yopilishi jurnalga yoziladi — yangi hodisa turi. Enum qiymati
    // qo'shilmasa yopish INSERT bosqichida yiqilardi.
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'loss_case_resolved'
    `);

    // Enum tipi har USTUNGA alohida (`<jadval>_<ustun>_enum`) — TypeORM
    // konvensiyasi. Umumiy nom qo'yilsa `migration:generate` har safar
    // tipni almashtirish migratsiyasini chiqarardi.
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."order_item_loss_cases_status_enum"
          AS ENUM ('open', 'resolved');
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."order_item_loss_cases_kind_enum"
          AS ENUM ('not_arrived', 'lost');
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."order_item_loss_cases_outcome_enum"
          AS ENUM ('found', 'compensated', 'written_off', 'entry_error');
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."order_item_loss_cases_from_status_enum" AS ENUM(
          'pending', 'in_transit', 'queued', 'washing', 'washed',
          'packaging', 'packaged', 'pending_intake', 'pending_storage',
          'in_storage', 'ready_for_delivery', 'out_for_delivery',
          'completed', 'cancelled', 'lost'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_item_loss_cases" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "order_item_id" uuid NOT NULL,
        "kind" "public"."order_item_loss_cases_kind_enum" NOT NULL DEFAULT 'lost',
        "from_status" "public"."order_item_loss_cases_from_status_enum",
        "reason" text,
        "status" "public"."order_item_loss_cases_status_enum" NOT NULL DEFAULT 'open',
        "due_at" TIMESTAMP,
        "outcome" "public"."order_item_loss_cases_outcome_enum",
        "conclusion" text,
        "opened_at" TIMESTAMP NOT NULL DEFAULT now(),
        "opened_by_id" uuid,
        "closed_at" TIMESTAMP,
        "closed_by_id" uuid,
        "last_reminder_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "pk_order_item_loss_cases" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_loss_cases_company_status_created"
        ON "order_item_loss_cases" ("company_id", "status", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_loss_cases_company_item"
        ON "order_item_loss_cases" ("company_id", "order_item_id")
    `);
    // Bitta buyumda bir vaqtning o'zida faqat BITTA ochiq ish bo'ladi.
    // Yopilganlari cheklanmaydi: buyum topilib yana yo'qolsa — yangi ish.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_loss_cases_open_item"
        ON "order_item_loss_cases" ("order_item_id")
        WHERE "status" <> 'resolved'
    `);

    for (const [constraint, column, table, onDelete] of [
      ['fk_loss_cases_company', 'company_id', 'companies', 'CASCADE'],
      ['fk_loss_cases_order', 'order_id', 'orders', 'CASCADE'],
      ['fk_loss_cases_item', 'order_item_id', 'order_items', 'CASCADE'],
      ['fk_loss_cases_opened_by', 'opened_by_id', 'users', 'SET NULL'],
      ['fk_loss_cases_closed_by', 'closed_by_id', 'users', 'SET NULL'],
    ]) {
      await queryRunner.query(`
        ALTER TABLE "order_item_loss_cases"
          DROP CONSTRAINT IF EXISTS "${constraint}"
      `);
      await queryRunner.query(`
        ALTER TABLE "order_item_loss_cases"
          ADD CONSTRAINT "${constraint}"
          FOREIGN KEY ("${column}") REFERENCES "${table}"("id") ON DELETE ${onDelete}
      `);
    }

    // Pul ishga bog'lanadi. `order_item_id` ATAYLAB saqlanadi: eski yozuvlar
    // va «bu buyum bizga qancha turdi?» so'rovi o'sha ustun ustida ishlaydi.
    await queryRunner.query(`
      ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "loss_case_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "loss_case_id" uuid
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_expenses_loss_case"
        ON "expenses" ("loss_case_id") WHERE "loss_case_id" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_payroll_adjustments_loss_case"
        ON "payroll_adjustments" ("loss_case_id") WHERE "loss_case_id" IS NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS "fk_expenses_loss_case"
    `);
    await queryRunner.query(`
      ALTER TABLE "expenses"
        ADD CONSTRAINT "fk_expenses_loss_case"
        FOREIGN KEY ("loss_case_id") REFERENCES "order_item_loss_cases"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments" DROP CONSTRAINT IF EXISTS "fk_payroll_adjustments_loss_case"
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        ADD CONSTRAINT "fk_payroll_adjustments_loss_case"
        FOREIGN KEY ("loss_case_id") REFERENCES "order_item_loss_cases"("id") ON DELETE SET NULL
    `);

    // ── Mavjud yo'qotishlardan ish ochish ─────────────────────────────────
    await queryRunner.query(`
      INSERT INTO "order_item_loss_cases" (
        "company_id", "order_id", "order_item_id", "kind", "from_status",
        "reason", "status", "outcome", "conclusion",
        "opened_at", "opened_by_id", "closed_at"
      )
      SELECT
        i."company_id",
        i."order_id",
        i."id",
        CASE WHEN i."lost_from_status" = 'pending_intake'
          THEN 'not_arrived'::"public"."order_item_loss_cases_kind_enum"
          ELSE 'lost'::"public"."order_item_loss_cases_kind_enum" END,
        i."lost_from_status"::text::"public"."order_item_loss_cases_from_status_enum",
        i."lost_reason",
        CASE WHEN money."has_money"
          THEN 'resolved'::"public"."order_item_loss_cases_status_enum"
          ELSE 'open'::"public"."order_item_loss_cases_status_enum" END,
        CASE
          WHEN money."has_expense"
            THEN 'compensated'::"public"."order_item_loss_cases_outcome_enum"
          WHEN money."has_penalty"
            THEN 'written_off'::"public"."order_item_loss_cases_outcome_enum"
          ELSE NULL END,
        CASE WHEN money."has_money"
          THEN 'Eski yozuvdan ko‘chirildi: tovon yoki jarima yozilgan edi.'
          ELSE NULL END,
        COALESCE(i."lost_at", i."created_at", now()),
        i."lost_by_id",
        CASE WHEN money."has_money" THEN now() ELSE NULL END
      FROM "order_items" i
      CROSS JOIN LATERAL (
        SELECT
          EXISTS (
            SELECT 1 FROM "expenses" e
            WHERE e."order_item_id" = i."id" AND e."status" <> 'rejected'
          ) AS "has_expense",
          EXISTS (
            SELECT 1 FROM "payroll_adjustments" a
            WHERE a."order_item_id" = i."id" AND a."type" = 'penalty'
          ) AS "has_penalty",
          (
            EXISTS (
              SELECT 1 FROM "expenses" e
              WHERE e."order_item_id" = i."id" AND e."status" <> 'rejected'
            )
            OR EXISTS (
              SELECT 1 FROM "payroll_adjustments" a
              WHERE a."order_item_id" = i."id" AND a."type" = 'penalty'
            )
          ) AS "has_money"
      ) money
      WHERE i."item_status" = 'lost'
        AND NOT EXISTS (
          SELECT 1 FROM "order_item_loss_cases" c WHERE c."order_item_id" = i."id"
        )
    `);

    // Mavjud pul yozuvlarini o'sha ishga bog'laymiz — hisobot birinchi
    // kunidanoq to'liq bo'lsin.
    await queryRunner.query(`
      UPDATE "expenses" e
      SET "loss_case_id" = c."id"
      FROM "order_item_loss_cases" c
      WHERE e."order_item_id" = c."order_item_id" AND e."loss_case_id" IS NULL
    `);
    await queryRunner.query(`
      UPDATE "payroll_adjustments" a
      SET "loss_case_id" = c."id"
      FROM "order_item_loss_cases" c
      WHERE a."order_item_id" = c."order_item_id" AND a."loss_case_id" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "expenses"
        DROP CONSTRAINT IF EXISTS "fk_expenses_loss_case",
        DROP COLUMN IF EXISTS "loss_case_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        DROP CONSTRAINT IF EXISTS "fk_payroll_adjustments_loss_case",
        DROP COLUMN IF EXISTS "loss_case_id"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "order_item_loss_cases"`);
    for (const type of ['outcome', 'kind', 'status', 'from_status']) {
      await queryRunner.query(
        `DROP TYPE IF EXISTS "public"."order_item_loss_cases_${type}_enum"`,
      );
    }
  }
}
