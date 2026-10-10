import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Shartli kelishilgan narx: «50 m² dan oshsa — 11 000 so'm». m² qabulda
 * emas, sexda o'lchanadi, shuning uchun operator kelishgan QOIDA alohida
 * saqlanadi, `service_price_overrides` esa hozir amaldagi narxlar bo'lib
 * qoladi (qayta hisoblashda qoidadan chiqariladi).
 *
 * Mavjud kelishilgan narxlar shartsiz qoida bo'lib ko'chadi — natija
 * o'zgarmaydi.
 */
export class ServicePriceRules1792580000000 implements MigrationInterface {
  name = 'ServicePriceRules1792580000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE orders ADD COLUMN IF NOT EXISTS service_price_rules jsonb NULL`,
    );
    await queryRunner.query(`
      UPDATE orders
         SET service_price_rules = service_price_overrides
       WHERE service_price_rules IS NULL
         AND service_price_overrides IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE orders DROP COLUMN IF EXISTS service_price_rules`,
    );
  }
}
