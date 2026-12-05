import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Yangi korxonalar shu tarifga tushadi» belgisi (2026-12-05). Ilgari yangi
 * korxona `companies.plan_code` ning baza sukutini (`'basic'`) olardi: «Asosiy»
 * tarif o'chirilsa, FK yangi korxona ochishni to'sardi. Endi bitta tarif
 * belgilanadi (qisman unikal indeks — ikkitasi bo'lmaydi) va u o'chmaydi.
 * Belgi avval `basic` ga, u bo'lmasa birinchi tarifga qo'yiladi.
 */
export class PlanDefault1794700000000 implements MigrationInterface {
  name = 'PlanDefault1794700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "company_plans" ADD COLUMN IF NOT EXISTS "is_default" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(`
      UPDATE "company_plans" SET "is_default" = true
       WHERE "code" = (
         SELECT "code" FROM "company_plans"
          ORDER BY ("code" = 'basic') DESC, "sort_order", "created_at"
          LIMIT 1
       )
         AND NOT EXISTS (SELECT 1 FROM "company_plans" WHERE "is_default")
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_company_plans_default" ON "company_plans" ("is_default") WHERE "is_default"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_company_plans_default"`);
    await queryRunner.query(
      `ALTER TABLE "company_plans" DROP COLUMN IF EXISTS "is_default"`,
    );
  }
}
