import { MigrationInterface, QueryRunner } from 'typeorm';

export class PlatformYandexGeocoder1792850000000 implements MigrationInterface {
  name = 'PlatformYandexGeocoder1792850000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "yandex_geocoder_api_key" character varying(255)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "yandex_geocoder_api_key"
    `);
  }
}
