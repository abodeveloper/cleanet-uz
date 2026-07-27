import { MigrationInterface, QueryRunner } from 'typeorm';

export class RewashPenaltyEnabled1784691000000 implements MigrationInterface {
  name = 'RewashPenaltyEnabled1784691000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        ADD COLUMN IF NOT EXISTS "rewash_penalty_enabled" boolean NOT NULL DEFAULT false
    `);
    // Avval summa belgilangan kompaniyalarda jarima ochiq qolsin.
    await queryRunner.query(`
      UPDATE "payroll_settings"
      SET "rewash_penalty_enabled" = true
      WHERE COALESCE("rewash_penalty_fixed", 0) > 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        DROP COLUMN IF EXISTS "rewash_penalty_enabled"
    `);
  }
}
