import { MigrationInterface, QueryRunner } from 'typeorm';

export class PayrollWorkerScope1784702000000 implements MigrationInterface {
  name = 'PayrollWorkerScope1784702000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "payrolls_scope_enum" AS ENUM ('period', 'worker');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);
    await queryRunner.query(`
      ALTER TABLE "payrolls"
        ADD COLUMN IF NOT EXISTS "scope" "payrolls_scope_enum" NOT NULL DEFAULT 'period'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payrolls" DROP COLUMN IF EXISTS "scope"
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "payrolls_scope_enum"`);
  }
}
