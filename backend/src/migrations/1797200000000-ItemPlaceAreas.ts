import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyumning quritish joyi va javoni QAYSI HUDUDDA: ikki hududda ham «A» joyi
 * bo'lishi mumkin. Bo'sh — «Umumiy» hudud (eski yozuvlar ham).
 */
export class ItemPlaceAreas1797200000000 implements MigrationInterface {
  name = 'ItemPlaceAreas1797200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "drying_area_id" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "rack_area_id" character varying(64)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN IF EXISTS "rack_area_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN IF EXISTS "drying_area_id"`,
    );
  }
}
