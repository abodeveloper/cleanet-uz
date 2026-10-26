import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bir mijoz — ko‘p manzil: buyurtmada o‘z manzili (`service_*`).
 * Bo‘sh = mijoz kartasidagi asosiy manzil (eski xatti-harakat).
 */
export class OrderServiceAddress1792880000000 implements MigrationInterface {
  name = 'OrderServiceAddress1792880000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "service_address" text
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "service_address_details" character varying(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "service_location_lat" numeric(10,7)
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "service_location_lng" numeric(10,7)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "service_location_lng"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "service_location_lat"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "service_address_details"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "service_address"
    `);
  }
}
