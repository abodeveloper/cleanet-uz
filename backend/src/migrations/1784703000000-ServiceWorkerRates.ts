import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xizmat bo'yicha ishchi tarifi: gilam m² 1600, palos m² 1000 kabi holatlar uchun.
 * 0 — kompaniya/xodim umumiy birlik tarifi ishlatiladi (eski xatti-harakat saqlanadi).
 */
export class ServiceWorkerRates1784703000000 implements MigrationInterface {
  name = 'ServiceWorkerRates1784703000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "services"
        ADD COLUMN IF NOT EXISTS "washer_rate" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "packager_rate" numeric(12,2) NOT NULL DEFAULT 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "services"
        DROP COLUMN IF EXISTS "washer_rate",
        DROP COLUMN IF EXISTS "packager_rate"
    `);
  }
}
