import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Aksiya/yangilik SMS'iga ROZILIK — buyurtma berish rozilik emas (Eskiz
 * shartnomasi 2.2, 4.1.8). Rozilik raqamga tegishli: kim, qachon, qayerdan.
 * Qoida — `modules/sms/promo-sms-rules.ts`.
 */
export class PromoSmsConsent1793820000000 implements MigrationInterface {
  name = 'PromoSmsConsent1793820000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customers"
        ADD COLUMN IF NOT EXISTS "promo_sms_consent_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "promo_sms_consent_source" varchar(16),
        ADD COLUMN IF NOT EXISTS "promo_sms_consent_by_id" uuid
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_customers_promo_sms_consent"
        ON "customers" ("company_id") WHERE "promo_sms_consent_at" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_customers_promo_sms_consent"`);
    await queryRunner.query(`
      ALTER TABLE "customers"
        DROP COLUMN IF EXISTS "promo_sms_consent_by_id",
        DROP COLUMN IF EXISTS "promo_sms_consent_source",
        DROP COLUMN IF EXISTS "promo_sms_consent_at"
    `);
  }
}
