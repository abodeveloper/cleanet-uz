import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Haydovchi ishni qayerdan boshlagani: mashinasi uyida turadigan haydovchi
 * sexga kelmaydi, reys hisobi sexdan emas, shu nuqtadan ketishi kerak.
 */
export class DriverDutyStartPoint1793070000000 implements MigrationInterface {
  name = 'DriverDutyStartPoint1793070000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "driver_duty_days"
        ADD COLUMN IF NOT EXISTS "start_lat" double precision,
        ADD COLUMN IF NOT EXISTS "start_lng" double precision
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "driver_duty_days"
        DROP COLUMN IF EXISTS "start_lat",
        DROP COLUMN IF EXISTS "start_lng"
    `);
  }
}
