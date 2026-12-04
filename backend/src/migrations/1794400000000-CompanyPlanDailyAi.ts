import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tarifga bir kishiga kunlik AI savollar maksimumi. `NULL` — platforma
 * qiymati («Asosiy» ham shunday), deploy'da hech kim o'zgarmaydi.
 * Tartib: korxona → tarif → platforma (`inheritLimit`).
 */
export class CompanyPlanDailyAi1794400000000 implements MigrationInterface {
  name = 'CompanyPlanDailyAi1794400000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "company_plans" ADD COLUMN IF NOT EXISTS "ai_daily_user_limit" int`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "company_plans" DROP COLUMN IF EXISTS "ai_daily_user_limit"`,
    );
  }
}
