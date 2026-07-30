import { MigrationInterface, QueryRunner } from 'typeorm';

export class PayrollEntriesOnSiteWasher1785910000000
  implements MigrationInterface
{
  name = 'PayrollEntriesOnSiteWasher1785910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."payroll_entries_role_enum"
        ADD VALUE IF NOT EXISTS 'on_site_washer'
    `);
  }

  public async down(): Promise<void> {
    // PG enum qiymatini olib tashlash xavfli — no-op
  }
}
