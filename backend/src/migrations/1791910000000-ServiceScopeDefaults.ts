import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Demo/katalog defaultlari:
 * - Parda yuvish → faqat sex
 * - Nom bilan tanilgan xizmatlarda bo'sh ishchi tariflarini to'ldirish
 * Divan yuvish seed da yaratiladi (joyida).
 */
export class ServiceScopeDefaults1791910000000 implements MigrationInterface {
  name = 'ServiceScopeDefaults1791910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "services"
      SET "fulfillment_scope" = 'workshop'
      WHERE "name" = 'Parda yuvish'
    `);

    await queryRunner.query(`
      UPDATE "services"
      SET
        "washer_rate" = CASE WHEN "washer_rate" = 0 THEN 2500 ELSE "washer_rate" END,
        "packager_rate" = CASE WHEN "packager_rate" = 0 THEN 800 ELSE "packager_rate" END,
        "on_site_washer_rate" = CASE WHEN "on_site_washer_rate" = 0 THEN 3500 ELSE "on_site_washer_rate" END
      WHERE "name" = 'Gilam yuvish'
    `);

    await queryRunner.query(`
      UPDATE "services"
      SET
        "washer_rate" = CASE WHEN "washer_rate" = 0 THEN 8000 ELSE "washer_rate" END,
        "packager_rate" = CASE WHEN "packager_rate" = 0 THEN 2000 ELSE "packager_rate" END,
        "on_site_washer_rate" = CASE WHEN "on_site_washer_rate" = 0 THEN 10000 ELSE "on_site_washer_rate" END
      WHERE "name" = 'Ko''rpacha yuvish'
    `);

    await queryRunner.query(`
      UPDATE "services"
      SET
        "washer_rate" = CASE WHEN "washer_rate" = 0 THEN 1500 ELSE "washer_rate" END,
        "packager_rate" = CASE WHEN "packager_rate" = 0 THEN 500 ELSE "packager_rate" END
      WHERE "name" = 'Parda yuvish'
    `);

    await queryRunner.query(`
      UPDATE "services"
      SET
        "on_site_washer_rate" = CASE WHEN "on_site_washer_rate" = 0 THEN 25000 ELSE "on_site_washer_rate" END,
        "fulfillment_scope" = 'on_site'
      WHERE "name" = 'Divan yuvish'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "services"
      SET "fulfillment_scope" = 'both'
      WHERE "name" = 'Parda yuvish'
    `);
  }
}
