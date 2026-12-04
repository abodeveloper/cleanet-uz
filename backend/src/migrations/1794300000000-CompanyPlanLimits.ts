import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tarif chegaralari: AI oylik $ va oylik SMS qismlari. `NULL` — platforma
 * qiymati (hozirgi «Asosiy» uchun ham), shuning uchun deploy'da hech bir
 * korxonaning chegarasi o'zgarmaydi. Tartib: korxona → tarif → platforma.
 */
export class CompanyPlanLimits1794300000000 implements MigrationInterface {
  name = 'CompanyPlanLimits1794300000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "company_plans" ADD COLUMN IF NOT EXISTS "ai_monthly_usd" numeric(10,2)`,
    );
    await q.query(
      `ALTER TABLE "company_plans" ADD COLUMN IF NOT EXISTS "sms_monthly_limit" int`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "company_plans" DROP COLUMN IF EXISTS "sms_monthly_limit"`,
    );
    await q.query(
      `ALTER TABLE "company_plans" DROP COLUMN IF EXISTS "ai_monthly_usd"`,
    );
  }
}
