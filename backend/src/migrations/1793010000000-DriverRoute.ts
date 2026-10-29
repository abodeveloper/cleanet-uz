import { MigrationInterface, QueryRunner } from 'typeorm';

/** Haydovchining «Bugungi reys» tartibi va tanlovi (`users.driver_route`). */
export class DriverRoute1793010000000 implements MigrationInterface {
  name = 'DriverRoute1793010000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "driver_route" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "driver_route"`);
  }
}
