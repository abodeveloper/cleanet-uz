import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Bayram qori (super admin); `null` — odatiy davr (`common/settings/snow-mode.ts`). */
export class PlatformSnowMode1799800000000 implements MigrationInterface {
  name = 'PlatformSnowMode1799800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "snow_mode" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "snow_mode"`,
    );
  }
}
