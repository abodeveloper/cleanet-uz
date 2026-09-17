import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona Click onlayn to‘lovi + to‘lovlarda external_* izlar.
 * Bank terminali to‘lovlari Click ga ko‘chiriladi (yangi yozuvlarda terminal yo‘q).
 */
export class CompanyClickOnline1791800000000 implements MigrationInterface {
  name = 'CompanyClickOnline1791800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "click_online_enabled" boolean NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "click_merchant_id" character varying(64)
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "click_service_id" character varying(64)
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "click_merchant_user_id" character varying(64)
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "click_secret_key" character varying(255)
    `);

    await queryRunner.query(`
      ALTER TABLE "payments"
      ADD COLUMN IF NOT EXISTS "external_provider" character varying(32)
    `);
    await queryRunner.query(`
      ALTER TABLE "payments"
      ADD COLUMN IF NOT EXISTS "external_id" character varying(128)
    `);
    await queryRunner.query(`
      ALTER TABLE "payments"
      ADD COLUMN IF NOT EXISTS "external_prepare_id" bigint
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_payments_company_external"
      ON "payments" ("company_id", "external_provider", "external_id")
      WHERE "external_provider" IS NOT NULL AND "external_id" IS NOT NULL
    `);

    // Eski terminal to‘lovlari — endi Click deb o‘qiladi (enum qiymati bazada qoladi).
    await queryRunner.query(`
      UPDATE "payments"
      SET "payment_method" = 'click'
      WHERE "payment_method" = 'terminal'
    `);

    // Defter: terminal hisobi → click (balans birlashadi).
    await queryRunner.query(`
      UPDATE "ledger_entries"
      SET "account" = 'click'
      WHERE "account" = 'terminal'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_payments_company_external"
    `);
    await queryRunner.query(`
      ALTER TABLE "payments" DROP COLUMN IF EXISTS "external_prepare_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "payments" DROP COLUMN IF EXISTS "external_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "payments" DROP COLUMN IF EXISTS "external_provider"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "click_secret_key"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "click_merchant_user_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "click_service_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "click_merchant_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "click_online_enabled"
    `);
  }
}
