import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tezkor yuvish narxi (rahbar, 2026-12-01). Tezkor buyurtma standartdan
 * qimmat, lekin katalogda bitta narx bor edi: operator har tezkor buyurtmada
 * kelishuv narxini qo'lda yozar, sotuvchi AI esa tezkor narxini umuman
 * bilmasdi. Faqat sexda — joyida yuvishda tur yo'q, o'z narxi bor.
 *
 * `NULL` = standart narx bilan bir xil — mavjud katalog o'zgarmaydi.
 */
export class ServiceExpressPrice1793940000000 implements MigrationInterface {
  name = 'ServiceExpressPrice1793940000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE services ADD COLUMN IF NOT EXISTS express_price_per_unit decimal(12,2) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE services DROP COLUMN IF EXISTS express_price_per_unit`,
    );
  }
}
