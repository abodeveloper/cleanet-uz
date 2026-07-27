import { MigrationInterface, QueryRunner } from 'typeorm';

export class RewashPenaltySplit1784690000000 implements MigrationInterface {
  name = 'RewashPenaltySplit1784690000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        ADD COLUMN IF NOT EXISTS "rewash_split_internal_washer_percent" numeric(6,3) NOT NULL DEFAULT 100,
        ADD COLUMN IF NOT EXISTS "rewash_split_client_washer_percent" numeric(6,3) NOT NULL DEFAULT 60
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        DROP COLUMN IF EXISTS "rewash_split_client_washer_percent",
        DROP COLUMN IF EXISTS "rewash_split_internal_washer_percent"
    `);
  }
}
