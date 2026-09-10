import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Quritish joylari — korxona sozlaydigan CHIZIQLI sxema (A, B, C …) va
 * ularning «tezkor uchun» belgilari.
 *
 * Bo'sh `{}` = sozlanmagan, ya'ni bugungi xatti-harakat: quritish joyi
 * erkin matn bo'lib qolaveradi. Mavjud yozuvlar tozalanmaydi — ular
 * buyumning haqiqiy joyi.
 */
export class DryingLocationLayout1790400000000 implements MigrationInterface {
  name = 'DryingLocationLayout1790400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "drying_locations" JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
    // Quritish joyi bo'yicha qidiruv — tanlash oynasidagi «nechta buyum».
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_order_items_drying_location"
        ON "order_items" ("company_id", "drying_location")
        WHERE "drying_location" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_order_items_drying_location"`,
    );
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "drying_locations"
    `);
  }
}
