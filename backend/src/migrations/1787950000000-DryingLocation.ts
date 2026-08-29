import { MigrationInterface, QueryRunner } from 'typeorm';

export class DryingLocation1787950000000 implements MigrationInterface {
  name = 'DryingLocation1787950000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        ADD COLUMN IF NOT EXISTS "drying_location" VARCHAR(50)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items" DROP COLUMN IF EXISTS "drying_location"
    `);
  }
}
