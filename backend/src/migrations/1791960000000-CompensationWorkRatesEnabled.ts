import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodim rejasi: ish tariflarini o‘chirish mumkin (faqat oylik/kunlik).
 * Default true — bugungi xatti-harakat: korxona/shaxsiy ish tariflari ishlayveradi.
 */
export class CompensationWorkRatesEnabled1791960000000
  implements MigrationInterface
{
  name = 'CompensationWorkRatesEnabled1791960000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "compensation_plans"
        ADD COLUMN IF NOT EXISTS "work_rates_enabled" boolean NOT NULL DEFAULT true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "compensation_plans"
        DROP COLUMN IF EXISTS "work_rates_enabled"
    `);
  }
}
