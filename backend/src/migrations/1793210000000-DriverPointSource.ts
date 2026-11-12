import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Haydovchi joy nuqtasining manbasi: `web` — brauzer (sahifa ochiq paytda),
 * bo'sh — mobil ilova. Brauzer jimligi «signal yo'q» deb hisoblanmaydi.
 */
export class DriverPointSource1793210000000 implements MigrationInterface {
  name = 'DriverPointSource1793210000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "driver_location_points" ADD COLUMN IF NOT EXISTS "source" varchar(8)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "driver_location_points" DROP COLUMN IF EXISTS "source"`,
    );
  }
}
