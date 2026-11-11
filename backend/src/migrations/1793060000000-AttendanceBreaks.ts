import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kun ichidagi tanaffuslar: xodim ketib, keyin qaytsa oradagi vaqt ishlangan
 * vaqtga kirmaydi. Ilgari qayta «Ishga keldim» ketishni o'chirib yuborardi.
 */
export class AttendanceBreaks1793060000000 implements MigrationInterface {
  name = 'AttendanceBreaks1793060000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "attendance_records" ADD COLUMN IF NOT EXISTS "breaks" jsonb NOT NULL DEFAULT '[]'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "attendance_records" DROP COLUMN IF EXISTS "breaks"`);
  }
}
