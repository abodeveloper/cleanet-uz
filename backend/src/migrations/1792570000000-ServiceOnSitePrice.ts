import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Joyida yuvish narxi. Bir xizmat sexda va mijoz manzilida turli narxda
 * bo'ladi (joyida — yo'l va yuvuvchining vaqti qo'shiladi), lekin katalogda
 * bitta `price_per_unit` bor edi va korxona ikkita bir xil nomli xizmat
 * ochishga majbur bo'lardi (nom esa unikal).
 *
 * `NULL` = sex narxi bilan bir xil — mavjud katalog o'zgarmaydi.
 */
export class ServiceOnSitePrice1792570000000 implements MigrationInterface {
  name = 'ServiceOnSitePrice1792570000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE services ADD COLUMN IF NOT EXISTS on_site_price_per_unit decimal(12,2) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE services DROP COLUMN IF EXISTS on_site_price_per_unit`,
    );
  }
}
