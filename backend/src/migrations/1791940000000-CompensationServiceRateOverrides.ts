import { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodim uchun xizmat kesimidagi shaxsiy birlik stavkalari (kompaniyadan farq). */
export class CompensationServiceRateOverrides1791940000000
  implements MigrationInterface
{
  name = 'CompensationServiceRateOverrides1791940000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "compensation_plans"
        ADD COLUMN IF NOT EXISTS "service_rate_overrides" jsonb
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "compensation_plans"
        DROP COLUMN IF EXISTS "service_rate_overrides"
    `);
  }
}
