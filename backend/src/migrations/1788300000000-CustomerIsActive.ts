import { MigrationInterface, QueryRunner } from 'typeorm';

export class CustomerIsActive1788300000000 implements MigrationInterface {
  name = 'CustomerIsActive1788300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customers"
      ADD COLUMN IF NOT EXISTS "is_active" boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_customers_company_active"
      ON "customers" ("company_id", "is_active")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_customers_company_active"`,
    );
    await queryRunner.query(`
      ALTER TABLE "customers" DROP COLUMN IF EXISTS "is_active"
    `);
  }
}
