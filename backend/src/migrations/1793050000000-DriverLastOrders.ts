import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Oxirgi buyurtmalar» — haydovchi qo'lidagilarni tugatadi, tizim unga yangi
 * buyurtma bermaydi. Ish kuni yopilmaydi, shuning uchun `ended_at` dan alohida.
 */
export class DriverLastOrders1793050000000 implements MigrationInterface {
  name = 'DriverLastOrders1793050000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "driver_duty_days" ADD COLUMN IF NOT EXISTS "last_orders_at" timestamptz`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "driver_duty_days" DROP COLUMN IF EXISTS "last_orders_at"`);
  }
}
