import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxonaga alohida kunlik maksimum va yangi korxonada AI standart holati.
 */
export class AiCompanyDailyAndNewDefault1793270000000 implements MigrationInterface {
  name = 'AiCompanyDailyAndNewDefault1793270000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "ai_daily_user_limit" int`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "ai_enabled_for_new" boolean NOT NULL DEFAULT true`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "ai_enabled_for_new"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "ai_daily_user_limit"`,
    );
  }
}
