import { MigrationInterface, QueryRunner } from 'typeorm';

export class PlatformYandexGeocoderEnabled1792860000000
  implements MigrationInterface
{
  name = 'PlatformYandexGeocoderEnabled1792860000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "yandex_geocoder_enabled" boolean NOT NULL DEFAULT true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "yandex_geocoder_enabled"
    `);
  }
}
