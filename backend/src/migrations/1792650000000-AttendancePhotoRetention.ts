import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Davomat surati saqlash muddati korxona sozlamasiga chiqdi (avval kodda
 * 90 kun qotirilgan edi). Standart — o'sha 90 kun: hech narsa o'zgarmaydi.
 */
export class AttendancePhotoRetention1792650000000 implements MigrationInterface {
  name = 'AttendancePhotoRetention1792650000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "attendance_photo_retention_days" integer NOT NULL DEFAULT 90`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "attendance_photo_retention_days"`,
    );
  }
}
