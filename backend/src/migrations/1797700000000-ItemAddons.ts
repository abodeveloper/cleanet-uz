import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qo'shimcha ish BUYUMGA: mijoz «ikki gilamdan bittasini yig'ib olib, solib
 * bering» deydi — buyurtma darajasidagi `service_addons` buni ifodalay olmaydi.
 * NULL — buyum buyurtma kelishuviga ergashadi (eski xatti-harakat), shuning
 * uchun eski qatorlar ko'chirilmaydi. Massiv (bo'sh ham) — buyumning o'zi.
 */
export class ItemAddons1797700000000 implements MigrationInterface {
  name = 'ItemAddons1797700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "addons" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN IF EXISTS "addons"`,
    );
  }
}
