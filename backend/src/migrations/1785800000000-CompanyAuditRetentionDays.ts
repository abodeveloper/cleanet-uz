import { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyAuditRetentionDays1785800000000
  implements MigrationInterface
{
  name = 'CompanyAuditRetentionDays1785800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "audit_retention_days" integer NOT NULL DEFAULT 365
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "audit_retention_days"
    `);
  }
}
