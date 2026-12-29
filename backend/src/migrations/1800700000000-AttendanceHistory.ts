import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Davomat jadvalining tarixi: o'tgan kun o'sha kunning jadvali bilan
 * baholanadi. `NULL` — hali o'zgarish bo'lmagan, joriy sozlama amal qiladi.
 */
export class AttendanceHistory1800700000000 implements MigrationInterface {
  name = 'AttendanceHistory1800700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "attendance_history" jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "attendance_schedule_history" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "attendance_schedule_history"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "attendance_history"`,
    );
  }
}
