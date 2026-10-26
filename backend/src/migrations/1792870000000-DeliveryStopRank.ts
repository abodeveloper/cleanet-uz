import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yetkazish reysi tartibi — haydovchi «Mashinada»dagi buyurtmalarni
 * ketma-ket qilib qo‘yadi. Bo‘sh = hali tartiblanmagan (ro‘yxat oxiri).
 */
export class DeliveryStopRank1792870000000 implements MigrationInterface {
  name = 'DeliveryStopRank1792870000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "delivery_stop_rank" integer
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_delivery_stop_rank"
        ON "orders" ("company_id", "delivery_driver_id", "delivery_stop_rank")
        WHERE "delivery_stop_rank" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_orders_delivery_stop_rank"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
      DROP COLUMN IF EXISTS "delivery_stop_rank"
    `);
  }
}
