import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona SMS balansi (reklama SMS'i uchun): to'ldirishlar va faqat
 * qo'shiladigan daftar; platforma sozlamalari — ustama, minimal to'ldirish,
 * kirish kodlari zaxirasi va onlayn to'ldirish o'chirgichi (standart o'chiq).
 */
export class SmsBalance1793830000000 implements MigrationInterface {
  name = 'SmsBalance1793830000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sms_topups" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'pending',
        "method" varchar(16) NOT NULL,
        "paid_at" timestamptz,
        "note" varchar(300),
        "created_by_id" uuid,
        "external_id" varchar(128),
        "external_prepare_id" varchar(64),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_sms_topups" PRIMARY KEY ("id"),
        CONSTRAINT "FK_sms_topups_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_sms_topups_company_created"
        ON "sms_topups" ("company_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sms_balance_entries" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "kind" varchar(16) NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "ref" varchar(80),
        "note" varchar(300),
        "created_by_id" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_sms_balance_entries" PRIMARY KEY ("id"),
        CONSTRAINT "FK_sms_balance_entries_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_sms_balance_entries_company"
        ON "sms_balance_entries" ("company_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sms_balance_entries_kind_ref"
        ON "sms_balance_entries" ("kind", "ref") WHERE "ref" IS NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        ADD COLUMN IF NOT EXISTS "sms_promo_markup_pct" int NOT NULL DEFAULT 20,
        ADD COLUMN IF NOT EXISTS "sms_topup_min" int NOT NULL DEFAULT 100000,
        ADD COLUMN IF NOT EXISTS "sms_service_reserve" int NOT NULL DEFAULT 300000,
        ADD COLUMN IF NOT EXISTS "sms_topup_enabled" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        DROP COLUMN IF EXISTS "sms_topup_enabled",
        DROP COLUMN IF EXISTS "sms_service_reserve",
        DROP COLUMN IF EXISTS "sms_topup_min",
        DROP COLUMN IF EXISTS "sms_promo_markup_pct"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "sms_balance_entries"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sms_topups"`);
  }
}
