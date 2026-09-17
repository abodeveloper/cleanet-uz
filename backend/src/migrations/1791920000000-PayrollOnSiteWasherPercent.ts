import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Foiz (percent) modelida joyida yuvuvchi uchun alohida ulush.
 * Ilgari ON_SITE_WASHER washer_percent ni meros qilardi — sex yuvuvchisi
 * bilan bir xil bo‘lib qolardi. Mavjud qatorlar washer_percent dan
 * ko‘chiriladi: sozlama o‘zgarmaguncha hisob bir xil qoladi.
 */
export class PayrollOnSiteWasherPercent1791920000000
  implements MigrationInterface
{
  name = 'PayrollOnSiteWasherPercent1791920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        ADD COLUMN IF NOT EXISTS "on_site_washer_percent" numeric(6,3) NOT NULL DEFAULT 0
    `);
    await queryRunner.query(`
      UPDATE "payroll_settings"
      SET "on_site_washer_percent" = "washer_percent"
      WHERE "on_site_washer_percent" = 0
        AND "washer_percent" <> 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        DROP COLUMN IF EXISTS "on_site_washer_percent"
    `);
  }
}
