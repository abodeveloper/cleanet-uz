import { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyCustomerPhone1785200000000 implements MigrationInterface {
  name = 'CompanyCustomerPhone1785200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "customer_phone" character varying(20)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "customer_phone"
    `);
  }
}
