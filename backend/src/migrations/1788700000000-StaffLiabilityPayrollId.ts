import { MigrationInterface, QueryRunner } from 'typeorm';

/** Kechish jarimasi qaysi oylik yopilishida ushlab qolinganini bog‘lash. */
export class StaffLiabilityPayrollId1788700000000 implements MigrationInterface {
  name = 'StaffLiabilityPayrollId1788700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "staff_liabilities"
        ADD COLUMN IF NOT EXISTS "payroll_id" uuid
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "staff_liabilities"
          ADD CONSTRAINT "FK_staff_liabilities_payroll"
          FOREIGN KEY ("payroll_id") REFERENCES "payrolls"("id") ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_staff_liabilities_payroll"
        ON "staff_liabilities" ("payroll_id")
        WHERE "payroll_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_staff_liabilities_payroll"`);
    await queryRunner.query(`
      ALTER TABLE "staff_liabilities"
        DROP CONSTRAINT IF EXISTS "FK_staff_liabilities_payroll",
        DROP COLUMN IF EXISTS "payroll_id"
    `);
  }
}
