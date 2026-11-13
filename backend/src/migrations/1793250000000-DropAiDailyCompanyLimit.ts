import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Xodimlar korxona bo'yicha kunlik jami» chegarasi olib tashlandi:
 * pulni oylik $, bitta odamni kunlik maksimum ushlaydi.
 */
export class DropAiDailyCompanyLimit1793250000000 implements MigrationInterface {
  name = 'DropAiDailyCompanyLimit1793250000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "ai_daily_company_limit"`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "ai_daily_company_limit" int NOT NULL DEFAULT 100`,
    );
  }
}
