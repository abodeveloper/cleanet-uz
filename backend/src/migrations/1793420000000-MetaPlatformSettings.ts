import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Meta ilovasi kalitlari — super admin sozlaydi (2026-11-19). */
export class MetaPlatformSettings1793420000000 implements MigrationInterface {
  name = 'MetaPlatformSettings1793420000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        ADD COLUMN IF NOT EXISTS "meta_app_id" varchar(64),
        ADD COLUMN IF NOT EXISTS "meta_app_secret" varchar(512),
        ADD COLUMN IF NOT EXISTS "meta_login_config_id" varchar(64),
        ADD COLUMN IF NOT EXISTS "meta_webhook_verify_token" varchar(64)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        DROP COLUMN IF EXISTS "meta_webhook_verify_token",
        DROP COLUMN IF EXISTS "meta_login_config_id",
        DROP COLUMN IF EXISTS "meta_app_secret",
        DROP COLUMN IF EXISTS "meta_app_id"
    `);
  }
}
