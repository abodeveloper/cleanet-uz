import { MigrationInterface, QueryRunner } from 'typeorm';

export class PlatformSettingsContacts1787100000000 implements MigrationInterface {
  name = 'PlatformSettingsContacts1787100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "support_phone" character varying(50)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "sales_phone" character varying(50)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "contact_telegram" character varying(100)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "contact_email" character varying(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "contact_instagram" character varying(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "contact_facebook" character varying(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "contact_website" character varying(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "working_hours" character varying(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "platform_version" character varying(32)
    `);

    await queryRunner.query(`
      UPDATE "platform_settings"
      SET
        "support_phone" = COALESCE("support_phone", '+998 71 200 12 34'),
        "sales_phone" = COALESCE("sales_phone", '+998 90 123 45 67'),
        "contact_telegram" = COALESCE("contact_telegram", '@smartwash_uz'),
        "contact_email" = COALESCE("contact_email", 'support@smartwash.uz'),
        "working_hours" = COALESCE("working_hours", 'Dushanba – Juma, 09:00 – 18:00'),
        "platform_version" = COALESCE("platform_version", '1.0.0')
      WHERE "id" = 'default'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "platform_version"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "working_hours"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "contact_website"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "contact_facebook"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "contact_instagram"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "contact_email"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "contact_telegram"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "sales_phone"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "support_phone"
    `);
  }
}
