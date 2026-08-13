import { MigrationInterface, QueryRunner } from 'typeorm';

export class PlatformSettingsGemini1786000000000 implements MigrationInterface {
  name = 'PlatformSettingsGemini1786000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "gemini_api_key" character varying(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "gemini_model" character varying(80)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "gemini_model"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "gemini_api_key"
    `);
  }
}
