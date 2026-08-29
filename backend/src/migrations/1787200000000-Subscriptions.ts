import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Obuna (tenant billing) poydevori.
 *
 * Muhim: mavjud korxonalarning barchasida `subscription_expires_at` NULL
 * qoladi — bu **cheksiz obuna** degani, ya'ni migratsiyadan keyin hech kim
 * to'satdan bloklanmaydi. Muddatni super admin har bir korxonaga o'zi qo'yadi.
 */
export class Subscriptions1787200000000 implements MigrationInterface {
  name = 'Subscriptions1787200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ===== companies: obuna muddati =====
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "subscription_started_at" TIMESTAMP WITH TIME ZONE
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "subscription_expires_at" TIMESTAMP WITH TIME ZONE
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "grace_days" integer
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "monthly_fee" numeric(12,2)
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "billing_note" character varying(500)
    `);

    // Cron va «tugayotganlar» filtri shu indeksga tayanadi.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_companies_subscription_expires_at"
      ON "companies" ("subscription_expires_at")
    `);

    // Obuna boshlanish sanasi ma'lum emas — korxona yaratilgan sana eng yaqin haqiqat.
    await queryRunner.query(`
      UPDATE "companies"
      SET "subscription_started_at" = "created_at"
      WHERE "subscription_started_at" IS NULL
    `);

    // ===== platform_settings: obuna defaultlari =====
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "subscription_grace_days" integer NOT NULL DEFAULT 3
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "subscription_warn_days" integer NOT NULL DEFAULT 7
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "subscription_trial_days" integer NOT NULL DEFAULT 14
    `);

    // ===== subscription_invoices =====
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "subscription_invoices_status_enum" AS ENUM ('paid', 'pending', 'cancelled');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "subscription_invoices_method_enum" AS ENUM ('cash', 'card', 'bank_transfer', 'payme', 'click', 'other');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "subscription_invoices" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "period_start" TIMESTAMP WITH TIME ZONE NOT NULL,
        "period_end" TIMESTAMP WITH TIME ZONE NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "status" "subscription_invoices_status_enum" NOT NULL DEFAULT 'paid',
        "method" "subscription_invoices_method_enum" NOT NULL DEFAULT 'cash',
        "paid_at" TIMESTAMP WITH TIME ZONE,
        "note" character varying(500),
        "created_by_id" uuid,
        "external_provider" character varying(32),
        "external_id" character varying(128),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_subscription_invoices" PRIMARY KEY ("id"),
        CONSTRAINT "FK_subscription_invoices_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_subscription_invoices_created_by" FOREIGN KEY ("created_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_subscription_invoices_company_period"
      ON "subscription_invoices" ("company_id", "period_end")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_subscription_invoices_company_period"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "subscription_invoices"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "subscription_invoices_method_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "subscription_invoices_status_enum"`,
    );

    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "subscription_trial_days",
      DROP COLUMN IF EXISTS "subscription_warn_days",
      DROP COLUMN IF EXISTS "subscription_grace_days"
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_companies_subscription_expires_at"`,
    );
    await queryRunner.query(`
      ALTER TABLE "companies"
      DROP COLUMN IF EXISTS "billing_note",
      DROP COLUMN IF EXISTS "monthly_fee",
      DROP COLUMN IF EXISTS "grace_days",
      DROP COLUMN IF EXISTS "subscription_expires_at",
      DROP COLUMN IF EXISTS "subscription_started_at"
    `);
  }
}
