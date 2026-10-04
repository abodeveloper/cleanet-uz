import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Haydovchining SAFAR uchun qat'iy summasi (so'm/safar).
 *
 * Ilgari haydovchi faqat buyurtma summasidan foiz olardi va u buyurtma
 * YOPILGANDA tushardi: olib kelgan haydovchi buyurtma yetkazilguncha
 * (ba'zan omborda haftalab) kutardi, bekor qilingan buyurtmada esa
 * bajarilgan safar umuman to'lanmasdi. Safar summasi safar sodir bo'lgan
 * payt yoziladi (sex ishi bilan bir qoida).
 *
 * - `payroll_settings` / `compensation_plans` — korxona va shaxsiy tarif;
 * - `orders.driver_*_fee` — safar paytidagi snapshot (tarif keyin
 *   o'zgarsa ham o'tgan safar puli o'zgarmaydi);
 * - `orders.*_fee_payroll_id` — muhr foizdan alohida (ikki marta to'lanmasin).
 *
 * Default 0 — bugungi xatti-harakat: korxona yoqmaguncha hech narsa o'zgarmaydi.
 */
export class DriverTripFee1792280000000 implements MigrationInterface {
  name = 'DriverTripFee1792280000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['payroll_settings', 'compensation_plans']) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "driver_pickup_fee" numeric(12,2) NOT NULL DEFAULT 0`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "driver_delivery_fee" numeric(12,2) NOT NULL DEFAULT 0`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "driver_pickup_fee" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "driver_delivery_fee" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "pickup_fee_payroll_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "delivery_fee_payroll_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const col of [
      'driver_pickup_fee',
      'driver_delivery_fee',
      'pickup_fee_payroll_id',
      'delivery_fee_payroll_id',
    ]) {
      await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "${col}"`);
    }
    for (const table of ['payroll_settings', 'compensation_plans']) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "driver_pickup_fee"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "driver_delivery_fee"`);
    }
  }
}
