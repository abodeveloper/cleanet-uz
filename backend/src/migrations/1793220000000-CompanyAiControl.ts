import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona bo'yicha AI boshqaruvi: yoqish/o'chirish (super admin), shu
 * korxonaning oylik $ hisobi (super admin) va rol bo'yicha kunlik
 * chegaralar (korxona rahbari). Default — bugungi xatti-harakat: AI yoqiq,
 * hisob platformaniki.
 */
export class CompanyAiControl1793220000000 implements MigrationInterface {
  name = 'CompanyAiControl1793220000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "ai_enabled" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "ai_monthly_usd" numeric(10,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "ai_role_limits" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "ai_role_limits"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "ai_monthly_usd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "ai_enabled"`,
    );
  }
}
