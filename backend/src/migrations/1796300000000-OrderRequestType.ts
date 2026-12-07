import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijoz Kabinet formasida «Tezkor» ni tanladi — operator qayta so'ramasin va
 * buyurtma standart narxda ochilib qolmasin. `NULL` — tanlov bo'lmagan (eski
 * so'rov, boshqa kanal, joyida yuvish, tezkor narxi yo'q xizmat).
 */
export class OrderRequestType1796300000000 implements MigrationInterface {
  name = 'OrderRequestType1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "order_type" character varying(16)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "order_type"`,
    );
  }
}
