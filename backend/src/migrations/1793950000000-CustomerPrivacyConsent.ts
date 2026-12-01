import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Shaxsiy ma'lumotlarga rozilik (Kabinet). Eski qatorlar BO'SH qoladi —
 * mijoz Kabinetni keyingi ochganda bir marta so'raladi (to'ldirish yo'q:
 * rozilikni faqat mijozning o'zi beradi). Qoida — `customer-app/privacy-consent.ts`.
 */
export class CustomerPrivacyConsent1793950000000 implements MigrationInterface {
  name = 'CustomerPrivacyConsent1793950000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customers"
        ADD COLUMN IF NOT EXISTS "pd_consent_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "pd_consent_version" smallint,
        ADD COLUMN IF NOT EXISTS "pd_consent_channel" varchar(16)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customers"
        DROP COLUMN IF EXISTS "pd_consent_channel",
        DROP COLUMN IF EXISTS "pd_consent_version",
        DROP COLUMN IF EXISTS "pd_consent_at"
    `);
  }
}
