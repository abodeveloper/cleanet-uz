import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * E'lonning SMS (reklama) kanali — 1-qism: matn va Eskiz moderatsiyasi;
 * taxmin uchun bir qism narxi (platforma sozlamasi).
 */
export class AnnouncementSms1793840000000 implements MigrationInterface {
  name = 'AnnouncementSms1793840000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "announcements"
        ADD COLUMN IF NOT EXISTS "sms_text" varchar(400),
        ADD COLUMN IF NOT EXISTS "sms_full" varchar(500),
        ADD COLUMN IF NOT EXISTS "sms_moderation" varchar(16),
        ADD COLUMN IF NOT EXISTS "sms_moderation_raw" varchar(32),
        ADD COLUMN IF NOT EXISTS "sms_submitted_at" timestamptz
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        ADD COLUMN IF NOT EXISTS "sms_promo_part_price" int NOT NULL DEFAULT 370
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "sms_promo_part_price"`);
    await queryRunner.query(`
      ALTER TABLE "announcements"
        DROP COLUMN IF EXISTS "sms_submitted_at",
        DROP COLUMN IF EXISTS "sms_moderation_raw",
        DROP COLUMN IF EXISTS "sms_moderation",
        DROP COLUMN IF EXISTS "sms_full",
        DROP COLUMN IF EXISTS "sms_text"
    `);
  }
}
