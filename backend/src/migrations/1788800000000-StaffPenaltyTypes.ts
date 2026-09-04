import { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodim jarimasi turi — staff_liabilities va payroll_adjustments. */
export class StaffPenaltyTypes1788800000000 implements MigrationInterface {
  name = 'StaffPenaltyTypes1788800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."staff_penalty_type_enum" AS ENUM(
          'waiver_rejected',
          'rewash',
          'cash_shortage',
          'late_logistics',
          'lost_item',
          'quality',
          'discipline',
          'other'
        );
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);

    await queryRunner.query(`
      ALTER TABLE "staff_liabilities"
        ADD COLUMN IF NOT EXISTS "penalty_type" "public"."staff_penalty_type_enum"
          NOT NULL DEFAULT 'waiver_rejected'
    `);

    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        ADD COLUMN IF NOT EXISTS "penalty_type" "public"."staff_penalty_type_enum"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments" DROP COLUMN IF EXISTS "penalty_type"
    `);
    await queryRunner.query(`
      ALTER TABLE "staff_liabilities" DROP COLUMN IF EXISTS "penalty_type"
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."staff_penalty_type_enum"`);
  }
}
