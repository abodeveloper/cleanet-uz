import { MigrationInterface, QueryRunner } from 'typeorm';

export class PickupInVanAt1788000000000 implements MigrationInterface {
  name = 'PickupInVanAt1788000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "pickup_in_van_at" TIMESTAMPTZ
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "pickup_in_van_at"
    `);
  }
}
