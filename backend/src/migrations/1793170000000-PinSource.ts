import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xarita nuqtasining MANBASI (`common/utils/pin-source.util.ts`): mijoz
 * yuborgan, xodim xaritada qo'ygan, tashrifdan, manzil qidiruvidan
 * (taxminiy) yoki maydon xodimi qo'ygan. Mavjud nuqtalar `NULL` qoladi —
 * manbasi noma'lum, ilgarigidek aniq hisoblanadi; faqat haydovchi qo'ygan
 * tasdiqlanmagan nuqtalar `field` deb belgilanadi (bu ma'lum).
 */
export class PinSource1793170000000 implements MigrationInterface {
  name = 'PinSource1793170000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customers"
        ADD COLUMN IF NOT EXISTS "location_source" varchar(16) NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "service_pin_source" varchar(16) NULL
    `);
    await queryRunner.query(`
      UPDATE "customers" SET "location_source" = 'field'
       WHERE "location_unverified_by_id" IS NOT NULL AND "location_source" IS NULL
    `);
    await queryRunner.query(`
      UPDATE "orders" SET "service_pin_source" = 'field'
       WHERE "service_pin_unverified_by_id" IS NOT NULL AND "service_pin_source" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "service_pin_source"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "location_source"`,
    );
  }
}
