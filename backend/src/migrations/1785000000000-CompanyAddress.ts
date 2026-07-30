import { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyAddress1785000000000 implements MigrationInterface {
  name = 'CompanyAddress1785000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "address" character varying(500)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "address"
    `);
  }
}
