import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yopilgan oylikda qayta yuvish jarimasi sozlamalari snapshot —
 * keyin sozlama o‘zgarsa ham yopilgan summa/qoida saqlanadi.
 */
export class PayrollRewashSnapshot1784708000000 implements MigrationInterface {
  name = 'PayrollRewashSnapshot1784708000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payrolls"
        ADD COLUMN IF NOT EXISTS "rewash_penalty_mode" character varying(30),
        ADD COLUMN IF NOT EXISTS "rewash_penalty_fixed" numeric(12,2),
        ADD COLUMN IF NOT EXISTS "rewash_free_quota" integer,
        ADD COLUMN IF NOT EXISTS "rewash_rate_threshold_percent" numeric(6,3)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payrolls"
        DROP COLUMN IF EXISTS "rewash_penalty_mode",
        DROP COLUMN IF EXISTS "rewash_penalty_fixed",
        DROP COLUMN IF EXISTS "rewash_free_quota",
        DROP COLUMN IF EXISTS "rewash_rate_threshold_percent"
    `);
  }
}
