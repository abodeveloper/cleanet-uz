import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Keshbek qaysi TO'LANGAN summadan yozilgani: qarz keyin to'lansa faqat
 * farqidan qo'shiladi. Eski lotlarda bo'sh — ular buyurtmaning to'liq
 * summasidan yozilgan, ustiga hech narsa qo'shilmaydi.
 */
export class BonusLotBase1798900000000 implements MigrationInterface {
  name = 'BonusLotBase1798900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "bonus_lots" ADD COLUMN IF NOT EXISTS "base_amount" numeric(12,2)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bonus_lots_order" ON "bonus_lots" ("order_id") WHERE "order_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_bonus_lots_order"`);
    await queryRunner.query(
      `ALTER TABLE "bonus_lots" DROP COLUMN IF EXISTS "base_amount"`,
    );
  }
}
