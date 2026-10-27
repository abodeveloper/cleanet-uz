import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Olib kelish reysi tartibi — haydovchi «Menda»dagi buyurtmalarni
 * ketma-ket qilib qo‘yadi. Bo‘sh = tartiblanmagan (navbat bo'yicha).
 */
export class PickupStopRank1792980000000 implements MigrationInterface {
  name = 'PickupStopRank1792980000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "pickup_stop_rank" integer
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
      DROP COLUMN IF EXISTS "pickup_stop_rank"
    `);
  }
}
