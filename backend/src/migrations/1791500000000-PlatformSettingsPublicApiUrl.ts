import { MigrationInterface, QueryRunner } from 'typeorm';

export class PlatformSettingsPublicApiUrl1791500000000
  implements MigrationInterface
{
  name = 'PlatformSettingsPublicApiUrl1791500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "public_api_base_url" character varying(512)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "public_api_base_url"
    `);
  }
}
