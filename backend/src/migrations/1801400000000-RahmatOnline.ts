import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rahmat (Multicard) onlayn to'lovi: korxona sozlamasi, to'lovdagi hisob izlari,
 * alohida to'lov usuli, daftar hisobi va pul joyi. Hammasi sukut bo'yicha o'chiq.
 * `down()` enum qiymatlarini O'CHIRMAYDI.
 */
export class RahmatOnline1801400000000 implements MigrationInterface {
  name = 'RahmatOnline1801400000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TYPE "public"."payments_payment_method_enum" ADD VALUE IF NOT EXISTS 'rahmat'`,
    );
    await q.query(
      `ALTER TYPE "public"."ledger_account_enum" ADD VALUE IF NOT EXISTS 'rahmat'`,
    );
    await q.query(
      `ALTER TYPE "public"."money_place_kind_enum" ADD VALUE IF NOT EXISTS 'rahmat'`,
    );

    await q.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "rahmat_online_enabled" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "rahmat_application_id" character varying(128),
        ADD COLUMN IF NOT EXISTS "rahmat_secret_key" character varying(255),
        ADD COLUMN IF NOT EXISTS "rahmat_store_id" character varying(64),
        ADD COLUMN IF NOT EXISTS "rahmat_mxik" character varying(32),
        ADD COLUMN IF NOT EXISTS "rahmat_package_code" character varying(32),
        ADD COLUMN IF NOT EXISTS "rahmat_vat_percent" integer NOT NULL DEFAULT 0
    `);
    await q.query(`
      ALTER TABLE "payments"
        ADD COLUMN IF NOT EXISTS "external_url" text,
        ADD COLUMN IF NOT EXISTS "external_amount" numeric(12,2),
        ADD COLUMN IF NOT EXISTS "external_expires_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "external_checked_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "external_issue" character varying(32)
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE "payments"
        DROP COLUMN IF EXISTS "external_issue",
        DROP COLUMN IF EXISTS "external_checked_at",
        DROP COLUMN IF EXISTS "external_expires_at",
        DROP COLUMN IF EXISTS "external_amount",
        DROP COLUMN IF EXISTS "external_url"
    `);
    await q.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "rahmat_vat_percent",
        DROP COLUMN IF EXISTS "rahmat_package_code",
        DROP COLUMN IF EXISTS "rahmat_mxik",
        DROP COLUMN IF EXISTS "rahmat_store_id",
        DROP COLUMN IF EXISTS "rahmat_secret_key",
        DROP COLUMN IF EXISTS "rahmat_application_id",
        DROP COLUMN IF EXISTS "rahmat_online_enabled"
    `);
  }
}
